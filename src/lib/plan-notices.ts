import { getCoupleAccessEndsAt } from "@/lib/events";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { formatEmailDate } from "@/lib/lead-emails";
import { daysUntil, subscriptionWindDown, type SubscriptionOwner } from "@/lib/plan-rules";
import { COUPLE_PURGE_GRACE_DAYS } from "@/lib/retention";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Emails that warn an owner before the plan rules close or delete anything
 * (plan-rules.ts, retention.ts). The nightly cron calls sendPlanNotices; each
 * notice goes once, recorded in `plan_notices`.
 */

export type NoticeKind = "plan_ended" | "galleries_closing" | "files_deleting" | "event_closing" | "event_deleting";

/** How many days ahead the "closing" and "deleting" warnings go out. */
export const NOTICE_LEAD_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type DueNotice = { kind: NoticeKind; ref: string; date: Date; eventTitle?: string };

/** A photographer whose paid plan ended: which notices are due now. */
export function photographerNoticesDue(owner: SubscriptionOwner, now = new Date()): DueNotice[] {
  const windDown = subscriptionWindDown(owner);
  if (!windDown) return [];
  const ref = windDown.endedAt.toISOString();
  const due: DueNotice[] = [];
  if (now < windDown.closesAt) {
    due.push({ kind: "plan_ended", ref, date: windDown.closesAt });
    if (daysUntil(windDown.closesAt, now) <= NOTICE_LEAD_DAYS) due.push({ kind: "galleries_closing", ref, date: windDown.closesAt });
  } else if (now < windDown.purgeAt && daysUntil(windDown.purgeAt, now) <= NOTICE_LEAD_DAYS) {
    due.push({ kind: "files_deleting", ref, date: windDown.purgeAt });
  }
  return due;
}

/** A One Event gallery: warn before it closes and before its files go. */
export function coupleNoticesDue(event: { id: string; title: string; accessEndsAt: string }, now = new Date()): DueNotice[] {
  const closes = new Date(event.accessEndsAt);
  const deletes = new Date(closes.getTime() + COUPLE_PURGE_GRACE_DAYS * DAY_MS);
  if (now < closes) {
    return daysUntil(closes, now) <= NOTICE_LEAD_DAYS
      ? [{ kind: "event_closing", ref: event.id, date: closes, eventTitle: event.title }]
      : [];
  }
  if (now < deletes && daysUntil(deletes, now) <= NOTICE_LEAD_DAYS) {
    return [{ kind: "event_deleting", ref: event.id, date: deletes, eventTitle: event.title }];
  }
  return [];
}

type Copy = { subject: string; lines: string[] };

function copyFor(notice: DueNotice, locale: "bs" | "en"): Copy {
  const date = formatEmailDate(notice.date.toISOString(), locale);
  const title = notice.eventTitle ?? "";
  if (locale === "en") {
    switch (notice.kind) {
      case "plan_ended":
        return {
          subject: "Your Confetti subscription has ended",
          lines: [
            "Your subscription has ended. Everything keeps working until " + date + ".",
            "After that your galleries close to clients and guests, and 60 days later every photo, video and event is deleted. Renew your plan and everything stays as it is.",
          ],
        };
      case "galleries_closing":
        return {
          subject: "Your galleries close on " + date,
          lines: [
            "On " + date + " your galleries close to clients and guests, because your subscription has ended.",
            "Renew your plan to keep them open, or download what you need before then.",
          ],
        };
      case "files_deleting":
        return {
          subject: "Your photos are deleted on " + date,
          lines: [
            "On " + date + " every photo, video and event in your account is deleted for good.",
            "Download anything you want to keep, or renew your plan and everything comes back.",
          ],
        };
      case "event_closing":
        return {
          subject: "Your gallery “" + title + "” closes on " + date,
          lines: [
            "Your private gallery “" + title + "” closes on " + date + ".",
            "Download the photos and videos you want to keep. After it closes you still have 30 days to download them in your dashboard.",
          ],
        };
      case "event_deleting":
        return {
          subject: "The files of “" + title + "” are deleted on " + date,
          lines: [
            "The photos and videos of “" + title + "” are deleted for good on " + date + ".",
            "Download anything you want to keep from your dashboard before then.",
          ],
        };
    }
  }
  switch (notice.kind) {
    case "plan_ended":
      return {
        subject: "Vaša Confetti pretplata je završila",
        lines: [
          "Vaša pretplata je završila. Sve i dalje radi do " + date + ".",
          "Nakon toga se galerije zatvaraju za klijente i goste, a 60 dana kasnije se brišu sve fotografije, video i događaji. Obnovite plan i sve ostaje kako jeste.",
        ],
      };
    case "galleries_closing":
      return {
        subject: "Vaše galerije se zatvaraju " + date,
        lines: [
          date + " se vaše galerije zatvaraju za klijente i goste, jer je pretplata završila.",
          "Obnovite plan da ostanu otvorene, ili do tada preuzmite ono što vam treba.",
        ],
      };
    case "files_deleting":
      return {
        subject: "Vaše fotografije se brišu " + date,
        lines: [
          date + " se trajno brišu sve fotografije, video i događaji na vašem nalogu.",
          "Preuzmite sve što želite sačuvati, ili obnovite plan i sve se vraća.",
        ],
      };
    case "event_closing":
      return {
        subject: "Galerija „" + title + "“ se zatvara " + date,
        lines: [
          "Vaša privatna galerija „" + title + "“ se zatvara " + date + ".",
          "Preuzmite fotografije i video koje želite sačuvati. Nakon zatvaranja imate još 30 dana da ih preuzmete u dashboardu.",
        ],
      };
    case "event_deleting":
      return {
        subject: "Fajlovi galerije „" + title + "“ se brišu " + date,
        lines: [
          "Fotografije i video galerije „" + title + "“ se trajno brišu " + date + ".",
          "Do tada preuzmite iz dashboarda sve što želite sačuvati.",
        ],
      };
  }
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderNotice(notice: DueNotice, locale: "bs" | "en") {
  const copy = copyFor(notice, locale);
  const link = `${env.appUrl.replace(/\/$/, "")}/${locale === "en" ? "en/" : ""}dashboard`;
  const cta = locale === "en" ? "Open your dashboard" : "Otvori dashboard";
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#2b2622;max-width:560px">
${copy.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("\n")}
<p><a href="${link}" style="color:#b4532a">${cta}</a></p>
<p style="color:#7a716a;font-size:14px">Confetti</p>
</div>`;
  const text = `${copy.lines.join("\n\n")}\n\n${cta}: ${link}\n\nConfetti`;
  return { subject: copy.subject, html, text };
}

/** Send every notice that is due and not yet sent. Returns how many went out. */
export async function sendPlanNotices(now = new Date()) {
  const admin = createSupabaseAdminClient();
  if (!admin) return { sent: 0, failed: 0 };

  const { data: owners } = await admin
    .from("users")
    .select("id, email, account_type, role, preferred_locale, subscription_status, subscription_external_id, subscription_event_at");

  const due: { userId: string; email: string; locale: "bs" | "en"; notice: DueNotice }[] = [];
  const couples: string[] = [];
  for (const owner of owners ?? []) {
    if (!owner.email || owner.role === "admin") continue;
    const locale = owner.preferred_locale === "en" ? "en" : "bs";
    if (owner.account_type === "couple") {
      couples.push(owner.id);
      continue;
    }
    for (const notice of photographerNoticesDue(owner, now)) due.push({ userId: owner.id, email: owner.email, locale, notice });
  }

  if (couples.length > 0) {
    const byId = new Map((owners ?? []).map((owner) => [owner.id as string, owner]));
    const { data: events } = await admin
      .from("events")
      .select("id, owner_user_id, title, created_at, event_date, expires_at")
      .in("owner_user_id", couples);
    for (const event of events ?? []) {
      const owner = byId.get(event.owner_user_id);
      if (!owner?.email) continue;
      const accessEndsAt = event.expires_at ?? getCoupleAccessEndsAt(event);
      for (const notice of coupleNoticesDue({ id: event.id, title: event.title, accessEndsAt }, now)) {
        due.push({ userId: owner.id, email: owner.email, locale: owner.preferred_locale === "en" ? "en" : "bs", notice });
      }
    }
  }

  let sent = 0;
  let failed = 0;
  for (const item of due) {
    // Claim the notice first: a second run (or a retry) finds it taken.
    const { error: claimError } = await admin
      .from("plan_notices")
      .insert({ user_id: item.userId, kind: item.notice.kind, ref: item.notice.ref });
    if (claimError) continue;

    const message = renderNotice(item.notice, item.locale);
    const result = await sendEmail({
      to: item.email,
      ...message,
      tag: `plan-${item.notice.kind.replace(/_/g, "-")}`,
      idempotencyKey: `plan-notice-${item.userId}-${item.notice.kind}-${item.notice.ref}`.slice(0, 256),
    });
    if (result.ok) {
      sent += 1;
    } else {
      failed += 1;
      // Free the claim so tomorrow's run tries again.
      await admin.from("plan_notices").delete().match({ user_id: item.userId, kind: item.notice.kind, ref: item.notice.ref });
      console.error("[plan-notices] send failed", { kind: item.notice.kind, error: result.error });
    }
  }
  return { sent, failed };
}
