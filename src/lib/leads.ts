import { randomBytes } from "node:crypto";

import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { TRIAL_DURATION_DAYS } from "@/lib/constants";
import { renderGuideEmail, type GuideEmailKind } from "@/lib/guide-emails";
import { renderLeadEmail, type LeadAccount } from "@/lib/lead-emails";
import {
  DEFAULT_LEAD_SETTINGS,
  OFFER_FULL_PRICE_BAM,
  OFFER_PRICE_BAM,
  daysLeft,
  dueLeadEmail,
  firstEmailKind,
  guideSchedule,
  leadSchedule,
  newLeadCode,
  normalizeLeadCode,
  offerTier,
  trialEndedWindow,
  trialOfferSchedule,
  type LeadEmailKind,
  type LeadSettings,
  type LeadStatus,
  type OfferTier,
  type OfferType,
} from "@/lib/lead-sequence";
import type { Locale } from "@/lib/i18n/index";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * The lead offer, server side: capture on /popust, the three emails, the code
 * at checkout, and what the admin sees at /admin/leads. The rules themselves
 * (when an email is due, what a code costs) are in lead-sequence.ts; this file
 * reads and writes the tables and talks to Resend.
 *
 * Tables (round5_leads.sql) are service role only.
 */

export type Lead = {
  id: string;
  email: string;
  locale: Locale;
  code: string;
  status: LeadStatus;
  created_at: string;
  reminder_at: string;
  final_at: string;
  expires_at: string;
  consent_at: string;
  consent_text: string;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  unsubscribe_token: string;
  unsubscribed_at: string | null;
  welcome_resent_at: string | null;
  redeemed_at: string | null;
  redeemed_user_id: string | null;
  redeemed_price_bam: number | null;
  redeemed_payment_id: string | null;
  last_checkout_error: string | null;
  last_checkout_error_at: string | null;
  /** "lead": signed up on /popust. "trial": a one-event account whose trial ended unpaid. */
  offer_type: OfferType;
  /** The account a "trial" offer was made for. */
  user_id: string | null;
  /** Guide leads: the first day of the wedding month, if they gave one. */
  event_month: string | null;
  /** False: a guide lead that asked for the guide and nothing else. */
  marketing_consent: boolean;
  /** When the code email may go out; the code is not applied on its own before. */
  offer_at: string;
};

export type LeadEmailRow = {
  lead_id: string;
  kind: LeadEmailKind;
  status: "sending" | "sent" | "failed";
  attempts: number;
  error: string | null;
  sent_at: string | null;
  updated_at: string;
};

/** A failed email is tried again on later runs, at most this many times in all. */
export const MAX_EMAIL_ATTEMPTS = 4;
/** A "sending" row older than this belongs to a run that died mid-send. */
const STALE_SENDING_MS = 30 * 60_000;

function admin() {
  return createSupabaseAdminClient();
}

function siteUrl() {
  return env.appUrl.replace(/\/$/, "");
}

export async function getLeadSettings(): Promise<LeadSettings> {
  const client = admin();
  if (!client) return DEFAULT_LEAD_SETTINGS;
  const { data } = await client
    .from("lead_settings")
    .select("is_active, valid_days, reminder_day, final_days_before, trial_is_active, trial_valid_days")
    .eq("id", 1)
    .maybeSingle();
  return { ...DEFAULT_LEAD_SETTINGS, ...((data as Partial<LeadSettings> | null) ?? {}) };
}

/** `%` and `_` are wildcards in ilike; an address can contain `_`. */
function exactIlike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * What kind of account, if any, holds this address right now. Read at send
 * time, so an email written after someone signs up tells them to sign in.
 */
export async function accountForEmail(email: string): Promise<LeadAccount> {
  const client = admin();
  if (!client) return "none";
  const { data } = await client
    .from("users")
    .select("account_type, subscription_status")
    .ilike("email", exactIlike(email))
    .limit(1)
    .maybeSingle();
  if (!data) return "none";
  if (data.account_type !== "couple") return "photographer";
  return data.subscription_status === "active" || data.subscription_status === "trialing" ? "paid" : "couple";
}

/**
 * The live code made for this address, if any: a one-event account signed up
 * with the address its code came to gets the discount without typing it.
 */
export async function activeLeadCodeForEmail(email: string | null | undefined): Promise<string | null> {
  const client = admin();
  if (!client || !email) return null;
  const { data } = await client
    .from("leads")
    .select("code")
    .eq("email", email.trim().toLowerCase())
    .eq("status", "active")
    .eq("marketing_consent", true)
    .gt("expires_at", new Date().toISOString())
    // A guide lead's code is not theirs to see until its email has gone out.
    .lte("offer_at", new Date().toISOString())
    .maybeSingle();
  return (data?.code as string | undefined) ?? null;
}

// ─── Offer at checkout ─────────────────────────────────────────────────────

export type ResolvedOffer =
  | { ok: true; lead: Lead; tier: OfferTier; priceBam: number; planId: string }
  | { ok: false; reason: "invalid" | "expired" | "redeemed" | "unavailable" };

/** The Whop plan that charges a tier's price; null until the owner sets it up. */
export function offerPlanId(tier: OfferTier): string | null {
  return (tier === "final" ? env.whopPlanOneEventOfferFinal : env.whopPlanOneEventOffer) ?? null;
}

/**
 * What a typed or linked code buys right now. The billing page and the
 * checkout route both ask this, so the price shown is the price charged.
 */
export async function resolveOffer(rawCode: string | null | undefined, now = new Date()): Promise<ResolvedOffer> {
  const code = rawCode ? normalizeLeadCode(rawCode) : null;
  if (!code) return { ok: false, reason: "invalid" };
  const client = admin();
  if (!client) return { ok: false, reason: "unavailable" };
  const { data } = await client.from("leads").select("*").eq("code", code).maybeSingle();
  const lead = data as Lead | null;
  if (!lead) return { ok: false, reason: "invalid" };
  if (lead.status === "redeemed") return { ok: false, reason: "redeemed" };
  const tier = offerTier(lead, now);
  if (!tier || lead.status === "expired") return { ok: false, reason: "expired" };
  const planId = offerPlanId(tier);
  if (!planId) return { ok: false, reason: "unavailable" };
  return { ok: true, lead, tier, priceBam: OFFER_PRICE_BAM[tier], planId };
}

/**
 * A checkout with this code failed at the payment provider. Kept on the lead
 * so /admin/leads shows the provider's reason after the runtime log is gone.
 */
export async function recordOfferCheckoutError(code: string, message: string) {
  const client = admin();
  if (!client) return;
  const { error } = await client
    .from("leads")
    .update({ last_checkout_error: message.slice(0, 900), last_checkout_error_at: new Date().toISOString() })
    .eq("code", code);
  if (error) console.error("[leads] could not record checkout error", { code, message: error.message });
}

/** Called by the Whop webhook once a purchase made with a code is paid. */
export async function markLeadRedeemed(input: { code: string; userId: string; planId: string | null; paymentId: string | null }) {
  const client = admin();
  if (!client) return;
  const price =
    input.planId && input.planId === env.whopPlanOneEventOfferFinal
      ? OFFER_PRICE_BAM.final
      : input.planId && input.planId === env.whopPlanOneEventOffer
        ? OFFER_PRICE_BAM.offer
        : null;
  const { error } = await client
    .from("leads")
    .update({
      status: "redeemed",
      redeemed_at: new Date().toISOString(),
      redeemed_user_id: input.userId,
      redeemed_price_bam: price,
      redeemed_payment_id: input.paymentId,
    })
    .eq("code", input.code)
    .neq("status", "redeemed");
  if (error) console.error("[leads] could not mark redeemed", { code: input.code, message: error.message });
}

// ─── Sending ───────────────────────────────────────────────────────────────

function redeemUrl(lead: Pick<Lead, "locale" | "code">) {
  return `${siteUrl()}/${lead.locale}/popust/iskoristi?kod=${encodeURIComponent(lead.code)}`;
}

export function unsubscribeUrl(lead: Pick<Lead, "locale" | "unsubscribe_token">) {
  return `${siteUrl()}/${lead.locale}/popust/odjava?t=${encodeURIComponent(lead.unsubscribe_token)}`;
}

export const GUIDE_PATH = "/bs/vodic/vjencanje";
export const GUIDE_PDF_PATH = "/vodic/confetti-vodic-za-vjencanje.pdf";

function isGuideKind(kind: LeadEmailKind): kind is GuideEmailKind {
  return kind === "guide" || kind === "nurture1" || kind === "nurture2";
}

function guideEmailInput(lead: Lead) {
  return {
    locale: lead.locale,
    marketing: lead.offer_type === "guide" ? lead.marketing_consent : null,
    pdfUrl: `${siteUrl()}${GUIDE_PDF_PATH}`,
    guideUrl: `${siteUrl()}${GUIDE_PATH}`,
    trialUrl: `${siteUrl()}/${lead.locale}/signup?intent=couple`,
    unsubscribeUrl: unsubscribeUrl(lead),
    siteUrl: siteUrl(),
  };
}

async function buildEmail(lead: Lead, kind: LeadEmailKind, now: Date) {
  if (isGuideKind(kind)) return renderGuideEmail(kind, guideEmailInput(lead));
  return renderLeadEmail(kind, {
    offerType: lead.offer_type,
    locale: lead.locale,
    code: lead.code,
    email: lead.email,
    account: await accountForEmail(lead.email),
    priceBam: OFFER_PRICE_BAM.offer,
    fullPriceBam: OFFER_FULL_PRICE_BAM,
    finalPriceBam: OFFER_PRICE_BAM.final,
    expiresAt: lead.expires_at,
    daysLeft: daysLeft(lead.expires_at, now),
    redeemUrl: redeemUrl(lead),
    unsubscribeUrl: unsubscribeUrl(lead),
    siteUrl: siteUrl(),
  });
}

/**
 * Send one email of the sequence, at most once. The (lead, kind) row is
 * claimed before Resend is called, so two runs at the same moment cannot both
 * send it; a failed row is retried on later runs up to MAX_EMAIL_ATTEMPTS.
 */
export async function sendLeadEmail(lead: Lead, kind: LeadEmailKind, now = new Date()): Promise<"sent" | "skipped" | "failed"> {
  const client = admin();
  if (!client) return "failed";

  let attempts = 1;
  const { error: claimError } = await client.from("lead_emails").insert({ lead_id: lead.id, kind, status: "sending" });
  if (claimError) {
    if (claimError.code !== "23505") {
      console.error("[leads] could not claim email", { leadId: lead.id, kind, message: claimError.message });
      return "failed";
    }
    const { data: row } = await client.from("lead_emails").select("*").eq("lead_id", lead.id).eq("kind", kind).maybeSingle();
    const existing = row as LeadEmailRow | null;
    if (!existing || existing.status === "sent" || existing.attempts >= MAX_EMAIL_ATTEMPTS) return "skipped";
    const stale = Date.now() - new Date(existing.updated_at).getTime() > STALE_SENDING_MS;
    if (existing.status === "sending" && !stale) return "skipped";
    attempts = existing.attempts + 1;
    // Take it over only if nobody else did in the meantime.
    const { data: taken } = await client
      .from("lead_emails")
      .update({ status: "sending", attempts, updated_at: new Date().toISOString() })
      .eq("lead_id", lead.id)
      .eq("kind", kind)
      .eq("attempts", existing.attempts)
      .select("lead_id");
    if (!taken?.length) return "skipped";
  }

  const email = await buildEmail(lead, kind, now);
  const result = await sendEmail({
    to: lead.email,
    subject: email.subject,
    html: email.html,
    text: email.text,
    tag: `lead-${kind}`,
    idempotencyKey: `lead-${lead.id}-${kind}-${attempts}`,
    headers: {
      "List-Unsubscribe": `<${siteUrl()}/api/leads/unsubscribe?t=${encodeURIComponent(lead.unsubscribe_token)}>, <mailto:${env.emailReplyTo}?subject=odjava>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });

  const stamp = new Date().toISOString();
  await client
    .from("lead_emails")
    .update(
      result.ok
        ? { status: "sent", provider_id: result.id, error: null, sent_at: stamp, updated_at: stamp }
        : {
            status: "failed",
            error: result.error,
            updated_at: stamp,
            // A setup failure (no key, unverified domain) does not use up a try:
            // the email goes out on the first run after the fix, however long
            // the fix takes, as long as the code has not expired.
            ...(result.setup ? { attempts: attempts - 1 } : {}),
          },
    )
    .eq("lead_id", lead.id)
    .eq("kind", kind);
  if (!result.ok) console.error("[leads] email failed", { leadId: lead.id, kind, error: result.error });
  return result.ok ? "sent" : "failed";
}

/** The welcome again, for someone who signs up twice or asks the admin; at most once an hour. */
export async function resendWelcome(lead: Lead): Promise<"sent" | "skipped" | "failed"> {
  // The guide is something they asked for again, not an offer: it goes even
  // after the code has expired.
  if (lead.offer_type !== "guide" && (lead.status !== "active" || lead.unsubscribed_at)) return "skipped";
  if (lead.welcome_resent_at && Date.now() - new Date(lead.welcome_resent_at).getTime() < 60 * 60_000) return "skipped";
  const client = admin();
  if (!client) return "failed";
  await client.from("leads").update({ welcome_resent_at: new Date().toISOString() }).eq("id", lead.id);
  const email = await buildEmail(lead, firstEmailKind(lead), new Date());
  const result = await sendEmail({
    to: lead.email,
    subject: email.subject,
    html: email.html,
    text: email.text,
    tag: "lead-welcome-again",
    headers: {
      "List-Unsubscribe": `<${siteUrl()}/api/leads/unsubscribe?t=${encodeURIComponent(lead.unsubscribe_token)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  if (!result.ok) console.error("[leads] welcome resend failed", { leadId: lead.id, error: result.error });
  return result.ok ? "sent" : "failed";
}

// ─── Capture ───────────────────────────────────────────────────────────────

export type CaptureResult = "sent" | "pending" | "existing" | "closed";

/**
 * A new email from /popust. One lead per address: someone who signs up again
 * gets their code again (if it is still good), not a second code.
 */
export async function captureLead(input: {
  email: string;
  locale: Locale;
  consentText: string;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  ipHash: string | null;
}): Promise<CaptureResult> {
  const client = admin();
  if (!client) throw new Error("Supabase admin is not configured.");
  const settings = await getLeadSettings();
  if (!settings.is_active) return "closed";

  const { data: existingRow } = await client.from("leads").select("*, lead_emails(kind, status)").eq("email", input.email).maybeSingle();
  if (existingRow) {
    const { lead_emails, ...lead } = existingRow as Lead & { lead_emails: { kind: string; status: string }[] };
    // The first welcome never went out: retry that one (claimed, so the daily
    // run cannot send it a second time). Otherwise send a copy.
    const welcomeSent = lead_emails.some((e) => e.kind === firstEmailKind(lead) && e.status === "sent");
    if (welcomeSent) await resendWelcome(lead);
    else if (lead.status === "active" && !lead.unsubscribed_at) await sendLeadEmail(lead, firstEmailKind(lead));
    return "existing";
  }

  const now = new Date();
  for (let tries = 0; tries < 5; tries += 1) {
    const { data, error } = await client
      .from("leads")
      .insert({
        email: input.email,
        locale: input.locale,
        code: newLeadCode(),
        ...leadSchedule(settings, now),
        consent_at: now.toISOString(),
        consent_text: input.consentText.slice(0, 500),
        source: input.source,
        medium: input.medium,
        campaign: input.campaign,
        ip_hash: input.ipHash,
        unsubscribe_token: randomBytes(24).toString("base64url"),
      })
      .select("*")
      .single();
    if (!error && data) {
      const outcome = await sendLeadEmail(data as Lead, "welcome", now);
      // A failed first send is retried by the daily run; the person still sees
      // "on its way", and the admin sees the failure.
      return outcome === "sent" ? "sent" : "pending";
    }
    if (error?.code !== "23505") throw new Error(error?.message ?? "Lead could not be saved.");
    // The same email at the same moment (a double click) is the other unique
    // conflict: answer as for an existing lead.
    if (error.message.includes("leads_email_unique")) return "existing";
    // Otherwise a code collided: draw another.
  }
  throw new Error("Could not draw a unique code.");
}

/** What a person sees after asking for the guide. */
export type GuideCaptureResult = "sent" | "pending" | "existing";

/**
 * A request for the wedding guide. Everyone gets the guide by email; only a
 * ticked marketing box adds the tips and the code, timed to the wedding month
 * (guideSchedule). One lead per address, as on /popust:
 * - an address already on our list gets the guide (at most hourly) and keeps
 *   whatever it had;
 * - a guide-only lead that now ticks the box, before any code email went
 *   out, is moved onto the sequence.
 * Not gated by the /popust on/off switch: the guide is not the offer.
 */
export async function captureGuideLead(input: {
  email: string;
  locale: Locale;
  eventMonth: string | null;
  marketing: boolean;
  consentText: string;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  ipHash: string | null;
}): Promise<GuideCaptureResult> {
  const client = admin();
  if (!client) throw new Error("Supabase admin is not configured.");
  const settings = await getLeadSettings();
  const now = new Date();
  const consentText = input.marketing
    ? input.consentText.slice(0, 500)
    : "Guide only: asked for the wedding guide on /vodic/vjencanje, no marketing consent.";

  const { data: existingRow } = await client.from("leads").select("*").eq("email", input.email).maybeSingle();
  if (existingRow) {
    let lead = existingRow as Lead;
    if (lead.offer_type === "guide" && !lead.marketing_consent && input.marketing && lead.status === "active") {
      const { data: updated } = await client
        .from("leads")
        .update({
          marketing_consent: true,
          consent_at: now.toISOString(),
          consent_text: consentText,
          event_month: input.eventMonth,
          unsubscribed_at: null,
          ...guideSchedule(input.eventMonth, settings, now),
        })
        .eq("id", lead.id)
        .select("*")
        .single();
      if (updated) lead = updated as Lead;
    }
    if (lead.offer_type === "guide") await resendWelcome(lead);
    else await sendGuideCopy(lead);
    return "existing";
  }

  for (let tries = 0; tries < 5; tries += 1) {
    const { data, error } = await client
      .from("leads")
      .insert({
        email: input.email,
        locale: input.locale,
        code: newLeadCode(),
        offer_type: "guide",
        event_month: input.eventMonth,
        marketing_consent: input.marketing,
        ...guideSchedule(input.eventMonth, settings, now),
        consent_at: now.toISOString(),
        consent_text: consentText,
        source: input.source ?? "vodic",
        medium: input.medium,
        campaign: input.campaign,
        ip_hash: input.ipHash,
        unsubscribe_token: randomBytes(24).toString("base64url"),
      })
      .select("*")
      .single();
    if (!error && data) {
      const outcome = await sendLeadEmail(data as Lead, "guide", now);
      return outcome === "sent" ? "sent" : "pending";
    }
    if (error?.code !== "23505") throw new Error(error?.message ?? "Lead could not be saved.");
    if (error.message.includes("leads_email_unique")) return "existing";
  }
  throw new Error("Could not draw a unique code.");
}

/**
 * The guide for someone already on a different list (a /popust signup): one
 * email, outside any sequence, at most hourly (shares welcome_resent_at).
 */
async function sendGuideCopy(lead: Lead): Promise<"sent" | "skipped" | "failed"> {
  if (lead.welcome_resent_at && Date.now() - new Date(lead.welcome_resent_at).getTime() < 60 * 60_000) return "skipped";
  const client = admin();
  if (!client) return "failed";
  await client.from("leads").update({ welcome_resent_at: new Date().toISOString() }).eq("id", lead.id);
  const email = renderGuideEmail("guide", guideEmailInput(lead));
  const result = await sendEmail({ to: lead.email, subject: email.subject, html: email.html, text: email.text, tag: "lead-guide-copy" });
  if (!result.ok) console.error("[leads] guide copy failed", { leadId: lead.id, error: result.error });
  return result.ok ? "sent" : "failed";
}

// ─── The daily run ─────────────────────────────────────────────────────────

export type SequenceReport = {
  expired: number;
  trialOffers: number;
  sent: Record<LeadEmailKind, number>;
  failed: number;
  skipped: number;
  remaining: number;
};

/** How far back the after-trial offer reaches: trials that ended in the last 3 days. */
const TRIAL_OFFER_LOOKBACK_DAYS = 3;

/**
 * Make an after-trial offer for every one-event account whose trial ended in
 * the last few days without a purchase. One per address, ever: an address
 * that already has a lead (from /popust or an earlier trial offer) is skipped.
 * The email itself goes out with the rest of the run.
 */
export async function createTrialOffers(settings: LeadSettings, now = new Date()): Promise<number> {
  const client = admin();
  if (!client || !settings.trial_is_active) return 0;
  const { createdFrom, createdTo } = trialEndedWindow(TRIAL_DURATION_DAYS, TRIAL_OFFER_LOOKBACK_DAYS, now);
  const { data: users } = await client
    .from("users")
    .select("id, email, preferred_locale, role, subscription_status")
    .eq("account_type", "couple")
    .gte("created_at", createdFrom)
    .lte("created_at", createdTo)
    .limit(500);
  const candidates = (users ?? []).filter(
    (u) => u.email && u.role !== "admin" && u.subscription_status !== "active" && u.subscription_status !== "trialing",
  );
  if (!candidates.length) return 0;

  const emails = candidates.map((u) => (u.email as string).trim().toLowerCase());
  const { data: existing } = await client.from("leads").select("email").in("email", emails);
  const taken = new Set((existing ?? []).map((l) => l.email as string));

  let made = 0;
  for (const user of candidates) {
    const email = (user.email as string).trim().toLowerCase();
    if (taken.has(email)) continue;
    const { error } = await client.from("leads").insert({
      email,
      locale: user.preferred_locale === "en" ? "en" : "bs",
      code: newLeadCode(),
      offer_type: "trial",
      user_id: user.id,
      ...trialOfferSchedule(settings.trial_valid_days, now),
      consent_at: now.toISOString(),
      // Not a consent given on a form: an offer to an existing customer about
      // the product they signed up for, one email, with an unsubscribe link.
      consent_text: "Existing account: one-event trial ended unpaid; one offer email (existing customer, unsubscribe in every email).",
      source: "trial",
      unsubscribe_token: randomBytes(24).toString("base64url"),
    });
    // A code collision or a race with /popust: tomorrow's run tries again.
    if (error) console.error("[leads] trial offer not saved", { userId: user.id, message: error.message });
    else made += 1;
  }
  return made;
}

/**
 * Make after-trial offers, expire old codes, then send every email that is due,
 * oldest leads first.
 * `limit` keeps a run inside the function's time and Resend's daily quota;
 * whatever is left goes out on the next run.
 */
export async function runLeadSequence({ limit = 80, now = new Date() }: { limit?: number; now?: Date } = {}): Promise<SequenceReport> {
  const report: SequenceReport = {
    expired: 0,
    trialOffers: 0,
    sent: { welcome: 0, reminder: 0, final: 0, trial: 0, guide: 0, nurture1: 0, nurture2: 0 },
    failed: 0,
    skipped: 0,
    remaining: 0,
  };
  const client = admin();
  if (!client) return report;
  const nowIso = now.toISOString();

  report.trialOffers = await createTrialOffers(await getLeadSettings(), now);

  const { data: expired } = await client
    .from("leads")
    .update({ status: "expired" })
    .eq("status", "active")
    .lte("expires_at", nowIso)
    .select("id");
  report.expired = expired?.length ?? 0;

  const { data } = await client
    .from("leads")
    .select("*, lead_emails(kind, status, attempts)")
    .eq("status", "active")
    .is("unsubscribed_at", null)
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: true })
    .limit(2000);

  type Row = Lead & { lead_emails: { kind: LeadEmailKind; status: string; attempts: number }[] };
  const due: { lead: Lead; kind: LeadEmailKind }[] = [];
  for (const row of (data ?? []) as Row[]) {
    // Sent, or failed for good, counts as done; a failure with tries left does not.
    const done = new Set(
      row.lead_emails.filter((e) => e.status === "sent" || (e.status === "failed" && e.attempts >= MAX_EMAIL_ATTEMPTS)).map((e) => e.kind),
    );
    const kind = dueLeadEmail(row, done, now);
    if (kind) due.push({ lead: row, kind });
  }

  for (const [index, item] of due.entries()) {
    if (index >= limit) {
      report.remaining = due.length - index;
      break;
    }
    const outcome = await sendLeadEmail(item.lead, item.kind, now);
    if (outcome === "sent") report.sent[item.kind] += 1;
    else if (outcome === "failed") report.failed += 1;
    else report.skipped += 1;
    // Resend allows a few requests a second; stay well under it.
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  console.log("[leads] sequence run", report);
  return report;
}

// ─── Unsubscribe ───────────────────────────────────────────────────────────

/** Stop the emails. The code itself keeps working until it expires. */
export async function unsubscribeLead(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return false;
  const client = admin();
  if (!client) return false;
  const { data } = await client
    .from("leads")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("unsubscribe_token", token)
    .is("unsubscribed_at", null)
    .select("id");
  if (data?.length) return true;
  // Already unsubscribed counts as success too.
  const { data: existing } = await client.from("leads").select("id").eq("unsubscribe_token", token).maybeSingle();
  return Boolean(existing);
}

// ─── Admin reads ───────────────────────────────────────────────────────────

export type AdminLead = Lead & {
  emails: Pick<LeadEmailRow, "kind" | "status" | "attempts" | "error" | "sent_at">[];
  /** A couple account with this email that has paid, with or without the code. */
  boughtWithoutCode: boolean;
};

export async function listLeadsForAdmin(filter: { status?: string; q?: string } = {}): Promise<AdminLead[]> {
  const client = admin();
  if (!client) return [];
  let query = client
    .from("leads")
    .select("*, lead_emails(kind, status, attempts, error, sent_at)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (filter.status === "unsubscribed") query = query.not("unsubscribed_at", "is", null);
  else if (filter.status === "active" || filter.status === "redeemed" || filter.status === "expired") query = query.eq("status", filter.status);
  const q = (filter.q ?? "").trim().toLowerCase().replace(/[,()*%\\:"']/g, "").slice(0, 80);
  if (q.length >= 2) query = query.or(`email.ilike.%${q}%,code.ilike.%${q.toUpperCase()}%`);
  const { data } = await query;
  type Row = Lead & { lead_emails: AdminLead["emails"] };
  const rows = (data ?? []) as Row[];

  // Did people who never used the code buy anyway? Match by account email.
  const open = rows.filter((r) => r.status !== "redeemed").map((r) => r.email);
  const paid = new Set<string>();
  for (let i = 0; i < open.length; i += 200) {
    const { data: users } = await client
      .from("users")
      .select("email")
      .in("email", open.slice(i, i + 200))
      .eq("account_type", "couple")
      .in("subscription_status", ["active", "trialing"]);
    for (const u of users ?? []) paid.add((u.email as string).toLowerCase());
  }

  return rows.map(({ lead_emails, ...lead }) => ({
    ...lead,
    emails: lead_emails ?? [],
    boughtWithoutCode: lead.status !== "redeemed" && paid.has(lead.email),
  }));
}

export type LeadStats = {
  total: number;
  last7Days: number;
  active: number;
  redeemed: number;
  expired: number;
  unsubscribed: number;
  revenueBam: number;
  emails: Record<LeadEmailKind, number>;
  failedEmails: number;
  /** The newest failure's message, so the admin sees why without opening a row. */
  lastError: { error: string; at: string } | null;
  sources: { source: string; count: number; redeemed: number }[];
};

export async function leadStats(): Promise<LeadStats> {
  const stats: LeadStats = {
    total: 0,
    last7Days: 0,
    active: 0,
    redeemed: 0,
    expired: 0,
    unsubscribed: 0,
    revenueBam: 0,
    emails: { welcome: 0, reminder: 0, final: 0, trial: 0, guide: 0, nurture1: 0, nurture2: 0 },
    failedEmails: 0,
    lastError: null,
    sources: [],
  };
  const client = admin();
  if (!client) return stats;
  const [{ data: leads }, { data: emails }] = await Promise.all([
    client.from("leads").select("status, created_at, unsubscribed_at, source, redeemed_price_bam").limit(50000),
    client.from("lead_emails").select("kind, status, error, updated_at").limit(150000),
  ]);
  const weekAgo = Date.now() - 7 * 86_400_000;
  const bySource = new Map<string, { count: number; redeemed: number }>();
  for (const l of leads ?? []) {
    stats.total += 1;
    if (new Date(l.created_at as string).getTime() >= weekAgo) stats.last7Days += 1;
    if (l.status === "active") stats.active += 1;
    if (l.status === "redeemed") {
      stats.redeemed += 1;
      stats.revenueBam += (l.redeemed_price_bam as number | null) ?? 0;
    }
    if (l.status === "expired") stats.expired += 1;
    if (l.unsubscribed_at) stats.unsubscribed += 1;
    const key = (l.source as string | null) ?? "direct";
    const entry = bySource.get(key) ?? { count: 0, redeemed: 0 };
    entry.count += 1;
    if (l.status === "redeemed") entry.redeemed += 1;
    bySource.set(key, entry);
  }
  for (const e of emails ?? []) {
    if (e.status === "sent") stats.emails[e.kind as LeadEmailKind] += 1;
    if (e.status === "failed") {
      stats.failedEmails += 1;
      const at = e.updated_at as string;
      if (e.error && (!stats.lastError || at > stats.lastError.at)) stats.lastError = { error: e.error as string, at };
    }
  }
  stats.sources = [...bySource.entries()]
    .map(([source, v]) => ({ source, ...v }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  return stats;
}
