import { randomInt } from "node:crypto";

import { ONE_EVENT_BAM, ONE_EVENT_OFFER_BAM, ONE_EVENT_OFFER_FINAL_BAM } from "@/lib/pricing";

/**
 * The rules of the lead offer, with no database or network in them, so they
 * can be tested on their own (lead-sequence.test.ts).
 *
 * Someone leaves an email on /popust and gets a code. From then on:
 *
 *   day 0                     welcome  – the code, One Event for 69 KM
 *   day `reminder_day`        reminder – only if the code is still unused
 *   `final_days_before`       final    – a further 5 KM off until it expires
 *     days before expiry
 *   day `valid_days`          the code expires
 *
 * The schedule is copied onto each lead when it signs up, so changing the
 * settings later never moves a date an email has already promised.
 *
 * A second kind of offer, `trial`, goes to a one-event account whose 7-day
 * trial ended without a purchase: one email ("trial"), the same 69 KM, valid
 * for `trial_valid_days`. No reminder and no last offer.
 *
 * A third kind, `guide`, comes from the wedding guide page (/vodic/vjencanje).
 * The guide itself goes out at once ("guide"). With the separate marketing
 * consent, two tips follow ("nurture1", "nurture2") and then the usual code
 * emails, timed to the month of the wedding (guideSchedule). Without it,
 * nothing else is ever sent.
 */

export type LeadEmailKind = "welcome" | "reminder" | "final" | "trial" | "guide" | "nurture1" | "nurture2";
export type LeadStatus = "active" | "redeemed" | "expired";
export type OfferType = "lead" | "trial" | "guide";

export type LeadSettings = {
  is_active: boolean;
  valid_days: number;
  reminder_day: number;
  final_days_before: number;
  trial_is_active: boolean;
  trial_valid_days: number;
};

export const DEFAULT_LEAD_SETTINGS: LeadSettings = {
  is_active: true,
  valid_days: 30,
  reminder_day: 10,
  final_days_before: 3,
  trial_is_active: true,
  trial_valid_days: 5,
};

/** No 0/O or 1/I: a code read off a phone screen and typed in must not be ambiguous. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_PATTERN = /^CONF-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

export function newLeadCode(): string {
  const pick = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `CONF-${pick()}-${pick()}`;
}

/** What people type: any case, spaces or dashes anywhere, the prefix or not. */
export function normalizeLeadCode(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);
  const body = compact.startsWith("CONF") ? compact.slice(4) : compact;
  if (body.length !== 8) return null;
  const code = `CONF-${body.slice(0, 4)}-${body.slice(4)}`;
  return CODE_PATTERN.test(code) ? code : null;
}

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

const DAY_MS = 86_400_000;

export function validSettings(s: LeadSettings): string | null {
  if (!Number.isInteger(s.valid_days) || s.valid_days < 7 || s.valid_days > 90) return "The code must be valid for 7 to 90 days.";
  if (!Number.isInteger(s.reminder_day) || s.reminder_day < 1) return "The reminder must come on day 1 or later.";
  if (!Number.isInteger(s.final_days_before) || s.final_days_before < 1) return "The last offer must start at least 1 day before expiry.";
  if (s.reminder_day >= s.valid_days - s.final_days_before) {
    return "The reminder must come before the last offer starts.";
  }
  if (!Number.isInteger(s.trial_valid_days) || s.trial_valid_days < 2 || s.trial_valid_days > 14) {
    return "The after-trial offer must be valid for 2 to 14 days.";
  }
  return null;
}

/** The dates a new lead gets, from the settings in force when it signs up. */
export function leadSchedule(settings: LeadSettings, now = new Date()) {
  const start = now.getTime();
  return {
    reminder_at: new Date(start + settings.reminder_day * DAY_MS).toISOString(),
    final_at: new Date(start + (settings.valid_days - settings.final_days_before) * DAY_MS).toISOString(),
    expires_at: new Date(start + settings.valid_days * DAY_MS).toISOString(),
  };
}

export type LeadTiming = {
  status: LeadStatus;
  offer_type?: OfferType;
  created_at?: string;
  /** When the code email may go out (guide leads wait for it). */
  offer_at?: string;
  /** False: a guide lead that wants the guide and nothing else. */
  marketing_consent?: boolean;
  reminder_at: string;
  final_at: string;
  expires_at: string;
  unsubscribed_at?: string | null;
};

export function isExpired(lead: Pick<LeadTiming, "expires_at">, now = new Date()) {
  return new Date(lead.expires_at).getTime() <= now.getTime();
}

/**
 * The email this lead should get now, if any. A lead that missed its reminder
 * (the sender did not run that day) and is already in the last-offer window
 * gets the last offer, not both.
 */
export function dueLeadEmail(lead: LeadTiming, sent: ReadonlySet<LeadEmailKind>, now = new Date()): LeadEmailKind | null {
  if (lead.status !== "active" || lead.unsubscribed_at || isExpired(lead, now)) return null;
  if (lead.offer_type === "trial") return sent.has("trial") ? null : "trial";
  const t = now.getTime();
  if (lead.offer_type === "guide") {
    if (!sent.has("guide")) return "guide";
    if (lead.marketing_consent === false) return null;
    const offerAt = lead.offer_at ? new Date(lead.offer_at).getTime() : 0;
    if (t < offerAt) {
      const created = lead.created_at ? new Date(lead.created_at).getTime() : t;
      for (const [kind, afterDays] of NURTURE_DAYS) {
        const at = created + afterDays * DAY_MS;
        // A tip is only worth sending while the offer is still ahead.
        if (!sent.has(kind) && t >= at && at < offerAt) return kind;
      }
      return null;
    }
  }
  if (!sent.has("welcome")) return "welcome";
  if (t >= new Date(lead.final_at).getTime()) return sent.has("final") ? null : "final";
  if (t >= new Date(lead.reminder_at).getTime() && !sent.has("reminder")) return "reminder";
  return null;
}

export type OfferTier = "offer" | "final";

/** Which price a code buys right now: the last offer is a window, not an email. */
export function offerTier(lead: Pick<LeadTiming, "final_at" | "expires_at" | "offer_type">, now = new Date()): OfferTier | null {
  const t = now.getTime();
  if (t >= new Date(lead.expires_at).getTime()) return null;
  // The after-trial offer has one price for its whole (short) life.
  if (lead.offer_type === "trial") return "offer";
  return t >= new Date(lead.final_at).getTime() ? "final" : "offer";
}

/** The first email of an offer: the code for a lead, the trial offer for an account. */
export function firstEmailKind(lead: { offer_type?: OfferType }): LeadEmailKind {
  if (lead.offer_type === "guide") return "guide";
  return lead.offer_type === "trial" ? "trial" : "welcome";
}

/**
 * The dates of an after-trial offer. It has no reminder or last offer, but the
 * table keeps the order reminder < final < expiry for every row, so both sit
 * just before expiry; offerTier() and dueLeadEmail() ignore them for "trial".
 */
export function trialOfferSchedule(validDays: number, now = new Date()) {
  const expires = now.getTime() + validDays * DAY_MS;
  return {
    reminder_at: new Date(expires - 2000).toISOString(),
    final_at: new Date(expires - 1000).toISOString(),
    expires_at: new Date(expires).toISOString(),
  };
}

/**
 * Which one-event accounts the after-trial offer is for, as a window on
 * `created_at`: the trial ended (TRIAL_DURATION_DAYS ago) at most
 * `lookbackDays` ago. The window keeps the first run from mailing every old
 * account at once; a day the sender misses is caught up the next day.
 */
export function trialEndedWindow(trialDays: number, lookbackDays: number, now = new Date()) {
  const endedBy = now.getTime() - trialDays * DAY_MS;
  return {
    createdFrom: new Date(endedBy - lookbackDays * DAY_MS).toISOString(),
    createdTo: new Date(endedBy).toISOString(),
  };
}

/** The two tips a guide lead gets before the offer, days after signing up. */
export const NURTURE_DAYS: readonly (readonly ["nurture1" | "nurture2", number])[] = [
  ["nurture1", 2],
  ["nurture2", 6],
];

/** How far ahead a wedding month may be: people plan a year, rarely three. */
const MAX_MONTHS_AHEAD = 36;

/**
 * "2027-06" from the form's month field, as the first day of that month
 * ("2027-06-01"). Null for nonsense, a month already over, or one more than
 * three years away. The current month is fine: some people find us late.
 */
export function parseEventMonth(raw: string | null | undefined, now = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec((raw ?? "").trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const ahead = (year - now.getUTCFullYear()) * 12 + (month - 1 - now.getUTCMonth());
  if (ahead < 0 || ahead > MAX_MONTHS_AHEAD) return null;
  return `${m[1]}-${m[2]}-01`;
}

/** We only know the month: count on the middle of it, at noon in Sarajevo. */
export function estimatedWeddingDate(eventMonth: string): Date {
  return new Date(`${eventMonth.slice(0, 7)}-15T10:00:00Z`);
}

/**
 * The dates a guide lead gets: when the code email goes out (`offer_at`), the
 * reminder, the last offer and the expiry. Couples buy a guest gallery a few
 * weeks before the wedding, not the day they download a checklist, so the
 * offer waits for that window and the code lasts until the wedding:
 *
 * - no month given:   a week of tips, then the usual /popust schedule
 * - more than 75 days: code 60 days before, reminder 30, last offer 10
 * - 15 to 75 days:     code now, reminder halfway, last offer 10 days before
 * - under 15 days:     code now, valid a week or until the wedding, last
 *                      offer for the final 3 days, no reminder
 */
export function guideSchedule(eventMonth: string | null, settings: LeadSettings, now = new Date()) {
  const t = now.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  if (!eventMonth) {
    const offer = new Date(t + 7 * DAY_MS);
    return { offer_at: offer.toISOString(), ...leadSchedule(settings, offer) };
  }
  const wedding = estimatedWeddingDate(eventMonth).getTime();
  const expires = wedding + DAY_MS;
  const daysToGo = (wedding - t) / DAY_MS;
  if (daysToGo > 75) {
    return {
      offer_at: iso(wedding - 60 * DAY_MS),
      reminder_at: iso(wedding - 30 * DAY_MS),
      final_at: iso(wedding - 10 * DAY_MS),
      expires_at: iso(expires),
    };
  }
  if (daysToGo >= 15) {
    const final = wedding - 10 * DAY_MS;
    return { offer_at: iso(t), reminder_at: iso(t + (final - t) / 2), final_at: iso(final), expires_at: iso(expires) };
  }
  // Short notice: no reminder. It sits a second before the last offer, which
  // wins whenever both are due (see dueLeadEmail), like the trial offer's.
  const shortExpiry = Math.max(expires, t + 7 * DAY_MS);
  const final = shortExpiry - 3 * DAY_MS;
  return { offer_at: iso(t), reminder_at: iso(final - 1000), final_at: iso(final), expires_at: iso(shortExpiry) };
}

export const OFFER_PRICE_BAM: Record<OfferTier, number> = { offer: ONE_EVENT_OFFER_BAM, final: ONE_EVENT_OFFER_FINAL_BAM };
export const OFFER_FULL_PRICE_BAM = ONE_EVENT_BAM;

/** Whole days left, counted up: 2.1 days left reads "3 days". */
export function daysLeft(expiresAt: string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / DAY_MS));
}

/** Short campaign labels from the ad's URL, trimmed to what the table holds. */
export function cleanUtm(value: string | null | undefined): string | null {
  const v = (value ?? "").trim().toLowerCase().replace(/[^a-z0-9._ -]/g, "").slice(0, 100);
  return v || null;
}
