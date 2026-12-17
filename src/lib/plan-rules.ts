/**
 * The rules the plans are sold on, in one place (owner's decisions, 2026-12-17).
 *
 * Kept free of server imports so pages, routes, the nightly cron and tests all
 * read the same numbers.
 *
 * - Guests upload until the event date + GUEST_UPLOAD_DAYS. One gallery is one
 *   event, so a photographer cannot reuse an old QR code for the next client.
 * - The photographer adds their own files until the event date +
 *   OWNER_UPLOAD_DAYS: enough to deliver the finals and add late ones.
 * - A gallery is open until its end date, which the photographer chooses. Open
 *   galleries count against the plan; a closed one frees its slot, is hidden
 *   from clients and guests, and is read-only for the owner (view, ZIP, delete).
 *   Reopening it takes a free slot again.
 * - When a paid subscription ends, everything keeps working for
 *   SUBSCRIPTION_GRACE_DAYS, then every gallery closes, and after
 *   SUBSCRIPTION_PURGE_DAYS the files and the events are deleted. Paying again
 *   before that brings everything back.
 */

export const GUEST_UPLOAD_DAYS = 30;
export const OWNER_UPLOAD_DAYS = 90;
/** One Event: the gallery is open this long from the event date (6 months). */
export const ONE_EVENT_ACCESS_DAYS = 183;
export const SUBSCRIPTION_GRACE_DAYS = 30;
export const SUBSCRIPTION_PURGE_DAYS = 90;

/** What a photographer can pick for how long the client's gallery stays open. */
export const GALLERY_DURATION_MONTHS = [1, 3, 6, 12] as const;
export type GalleryDuration = (typeof GALLERY_DURATION_MONTHS)[number] | "none";
export const DEFAULT_GALLERY_DURATION: GalleryDuration = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

type Dated = { created_at: string; event_date: string | null };

/** The day the plan's windows count from: the event date, else creation. */
export function eventAnchor(event: Dated): Date {
  return new Date(event.event_date ?? event.created_at);
}

/** End of the given day + n days, so "30 days after" includes the whole 30th day. */
function endOfDayPlus(anchor: Date, days: number): Date {
  const end = new Date(anchor);
  end.setUTCHours(23, 59, 59, 999);
  return new Date(end.getTime() + days * DAY_MS);
}

export function guestUploadEndsAt(event: Dated): Date {
  return endOfDayPlus(eventAnchor(event), GUEST_UPLOAD_DAYS);
}

export function ownerUploadEndsAt(event: Dated): Date {
  return endOfDayPlus(eventAnchor(event), OWNER_UPLOAD_DAYS);
}

/**
 * The gallery's end date for a chosen duration: whole calendar months after
 * the event date, at the end of that day. "none" means no end date: the
 * gallery stays open (and keeps its slot) while the subscription runs.
 */
export function galleryEndsAt(eventDate: string, duration: GalleryDuration): string | null {
  if (duration === "none") return null;
  const end = new Date(eventDate);
  end.setUTCMonth(end.getUTCMonth() + duration);
  end.setUTCHours(23, 59, 59, 999);
  return end.toISOString();
}

export function parseGalleryDuration(value: unknown): GalleryDuration {
  if (value === "none") return "none";
  const months = Number(value);
  return (GALLERY_DURATION_MONTHS as readonly number[]).includes(months)
    ? (months as GalleryDuration)
    : DEFAULT_GALLERY_DURATION;
}

/** A gallery whose end date has passed: closed to clients, read-only for the owner. */
export function isGalleryClosed(event: { expires_at: string | null; status?: string | null }, now = new Date()) {
  if (event.status === "archived") return true;
  return Boolean(event.expires_at && new Date(event.expires_at).getTime() < now.getTime());
}

export type SubscriptionOwner = {
  account_type?: string | null;
  role?: string | null;
  subscription_status?: string | null;
  subscription_external_id?: string | null;
  /** When the last billing event was applied: for an ended plan, when it ended. */
  subscription_event_at?: string | null;
};

export type WindDown = {
  /** When the plan ended. */
  endedAt: Date;
  /** Galleries close to clients and uploads stop. */
  closesAt: Date;
  /** Files and events are deleted. */
  purgeAt: Date;
};

/**
 * The schedule after a photographer's paid plan ended, or null when it has
 * not (still paying, never paid, admin, couple). Someone who never paid is on
 * the trial rules in retention.ts instead.
 */
export function subscriptionWindDown(owner: SubscriptionOwner): WindDown | null {
  if (owner.role === "admin" || owner.account_type === "couple") return null;
  if (owner.subscription_status !== "canceled") return null;
  if (!owner.subscription_external_id || !owner.subscription_event_at) return null;
  const endedAt = new Date(owner.subscription_event_at);
  if (Number.isNaN(endedAt.getTime())) return null;
  return {
    endedAt,
    closesAt: new Date(endedAt.getTime() + SUBSCRIPTION_GRACE_DAYS * DAY_MS),
    purgeAt: new Date(endedAt.getTime() + SUBSCRIPTION_PURGE_DAYS * DAY_MS),
  };
}

export type WindDownPhase = "none" | "grace" | "closed" | "purge";

export function windDownPhase(windDown: WindDown | null, now = new Date()): WindDownPhase {
  if (!windDown) return "none";
  if (now.getTime() >= windDown.purgeAt.getTime()) return "purge";
  if (now.getTime() >= windDown.closesAt.getTime()) return "closed";
  return "grace";
}

/** Days left until a moment, rounded up, never negative. */
export function daysUntil(moment: Date, now = new Date()) {
  return Math.max(0, Math.ceil((moment.getTime() - now.getTime()) / DAY_MS));
}
