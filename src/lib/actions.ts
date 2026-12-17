"use server";

import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { isValidPublicProfileUrl, normalizeAccountType, resolveAccountRedirect } from "@/lib/account";
import { SIGNUP_COOKIE } from "@/lib/analytics";
import { authErrorCode } from "@/lib/auth-errors";
import { getAccountTypeForUser, getRequiredUser, getUserProfile } from "@/lib/auth";
import { GALLERY_UNLOCK_RATE_LIMIT, PROFILE_AVATAR_MAX_MB } from "@/lib/constants";
import { env } from "@/lib/env";
import {
  CURRENT_PASSWORD_WRONG,
  PASSWORD_MISMATCH,
  PASSWORD_UPDATED,
  passwordMeetsPolicy,
  RESET_LINK_SENT,
  RESET_RATE_LIMITED,
  RESET_SESSION_EXPIRED,
  SAME_PASSWORD,
  WEAK_PASSWORD,
} from "@/lib/password-policy";
import { readOfferCode } from "@/lib/offer-cookie";
import { galleryEndsAt, isGalleryClosed, parseGalleryDuration } from "@/lib/plan-rules";

const GALLERY_PIN_WRONG = "GALLERY_PIN_WRONG";
const GALLERY_PIN_RATE_LIMITED = "GALLERY_PIN_RATE_LIMITED";
import {
  createEvent,
  createGallerySection,
  deleteGallerySection,
  eventHasGuestUploads,
  getAccountUsage,
  getCoupleAccessEndsAt,
  getOwnerEventBySlug,
  getPublicEventBySlug,
  guestUploadLimitFor,
  incrementRateLimitCount,
  listOwnerEvents,
  permanentlyDeleteEventBySlug,
  renameGallerySection,
  updateEvent,
  validateCoupleExpiry,
  verifyGalleryPinAndGrantAccess,
} from "@/lib/events";
import { COPY_FIELDS, sanitizeCustomCopy } from "@/lib/custom-copy";
import { isRateLimited } from "@/lib/rate-limit";
import { isUserAvatarKey, reportForeignKey } from "@/lib/object-keys";
import { deleteStoredObject, putStoredObject } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function loginAction(_: { error?: string } | undefined | void, formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: authErrorCode(error) };
  }

  const accountType = await getAccountTypeForUser(supabase, data.user.id, data.user.user_metadata?.account_type);
  // Came from a discount email: straight to where the discount is applied.
  if (accountType === "couple" && (await readOfferCode())) redirect("/dashboard/billing");
  redirect(resolveAccountRedirect(accountType));
}

function normalizePlanTier(raw: FormDataEntryValue | null): "solo" | "pro" {
  return raw === "pro" ? "pro" : "solo";
}

export async function signupAction(_: { error?: string } | undefined | void, formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("fullName") ?? "");
  const intent = normalizeAccountType(formData.get("intent"));
  const planTier = normalizePlanTier(formData.get("plan"));
  // The language they signed up in. The signup trigger stores it as the
  // account's preferred locale, and the confirmation email reads it too.
  const locale = formData.get("locale") === "bs" ? "bs" : "en";
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  if (!passwordMeetsPolicy(password)) {
    return { error: WEAK_PASSWORD };
  }

  // A new account starts by making its event. Only someone who came through a
  // discount email's link (offer=1) lands where the discount is applied; a
  // code cookie left from an earlier visit no longer decides it (2026-12-06).
  const fromOffer = formData.get("offer") === "1";
  // A photographer starts on the dashboard's welcome (several clients ahead,
  // not one event to set up now); a couple goes straight to their event.
  const localeBase = locale === "bs" ? "/bs" : "";
  const nextPath =
    intent === "couple" && fromOffer && (await readOfferCode())
      ? "/dashboard/billing"
      : intent === "photographer"
        ? `${localeBase}/dashboard`
        : `${localeBase}/dashboard/events/new`;
  const redirectTo = `${env.appUrl.replace(/\/$/, "")}/auth/confirm?next=${encodeURIComponent(nextPath)}`;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectTo,
      // user_metadata is the user's to edit and can be sent to Supabase
      // directly, so nothing here may grant anything — the signup trigger
      // ignores any `role` and treats plan_tier as a hint the payment webhooks
      // overwrite (see supabase/migrations/stop_trusting_signup_metadata.sql).
      data: {
        full_name: fullName,
        account_type: intent,
        plan_tier: planTier,
        locale,
      },
    },
  });

  if (error) {
    return { error: authErrorCode(error) };
  }

  // Read once by the analytics component, which sends `sign_up` only if the
  // visitor agreed to analytics; otherwise it expires unread in ten minutes.
  (await cookies()).set(SIGNUP_COOKIE, intent, { path: "/", maxAge: 600, sameSite: "lax", secure: process.env.NODE_ENV === "production" });

  if (!data.session) {
    redirect(`/signup/verify?intent=${intent}&email=${encodeURIComponent(email)}`);
  }

  redirect(nextPath);
}

export async function requestPasswordResetAction(
  _: { error?: string; success?: string } | undefined | void,
  formData: FormData,
) {
  const email = String(formData.get("email") ?? "");
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${env.appUrl.replace(/\/$/, "")}/auth/confirm?next=/reset-password`,
  });

  if (error) {
    // Codes, not English, so the form can answer in the reader's language.
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: RESET_RATE_LIMITED };
    }
    return { error: authErrorCode(error) };
  }

  return { success: RESET_LINK_SENT };
}

export async function resetPasswordAction(
  _: { error?: string; success?: string } | undefined | void,
  formData: FormData,
) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  if (!passwordMeetsPolicy(password)) {
    return { error: WEAK_PASSWORD };
  }

  if (password !== confirmPassword) {
    return { error: PASSWORD_MISMATCH };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: RESET_SESSION_EXPIRED };
  }

  const { error } = await supabase.auth.updateUser({
    password,
  });

  if (error) {
    return { error: error.message };
  }

  return { success: PASSWORD_UPDATED };
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  redirect("/");
}

export async function createEventAction(_: { error?: string } | undefined | void, formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let slug: string;

  try {
    const accountType = await getAccountTypeForUser(supabase, user.id, user.user_metadata?.account_type);
    if (accountType === "couple") {
      const existingEvents = await listOwnerEvents(user.id);
      if (existingEvents.length > 0) {
        redirect("/dashboard/couple");
      }
    } else {
      const usage = await getAccountUsage(user.id);
      if (usage.remainingEventSlots <= 0) {
        // A code, so the wizard says it in the reader's language.
        throw new Error(`EVENT_LIMIT:${usage.activeEventLimit}`);
      }
    }
    // Every event needs a date: the upload windows and the gallery's end date
    // count from it (plan-rules.ts).
    const eventDate = String(formData.get("eventDate") ?? "");
    if (!eventDate) {
      throw new Error("EVENT_DATE_REQUIRED");
    }
    const expiresAt =
      accountType === "couple"
        ? validateCoupleExpiry(undefined, getCoupleAccessEndsAt({
            created_at: new Date().toISOString(),
            event_date: eventDate,
          }))
        : (galleryEndsAt(eventDate, parseGalleryDuration(formData.get("galleryDuration"))) ?? undefined);

    slug = await createEvent({
      ownerUserId: user.id,
      title: String(formData.get("title") ?? ""),
      clientName: String(formData.get("clientName") ?? ""),
      eventDate,
      expiresAt,
      uploadPin: String(formData.get("uploadPin") ?? ""),
      galleryPin: String(formData.get("galleryPin") ?? ""),
      allowGuestUpload: formData.get("allowGuestUpload") === "on",
      allowGuestVideo: formData.get("allowGuestVideo") === "on",
      requirePinForUpload: formData.get("requirePinForUpload") === "on",
      requirePinForGallery: formData.get("requirePinForGallery") === "on",
      maxGuestUploadMb: guestUploadLimitFor(accountType, Number(formData.get("maxGuestUploadMb") ?? "250")),
    });

  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to create event.",
    };
  }

  redirect(`/dashboard/events/${slug}`);
}

export async function updatePhotographerProfileAction(
  _: { error?: string; success?: string } | undefined | void,
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const profile = await getUserProfile(supabase, user.id);
  if (!profile) {
    return { error: "Profile not found." };
  }

  const websiteUrl = String(formData.get("websiteUrl") ?? "").trim();
  const instagramUrl = String(formData.get("instagramUrl") ?? "").trim();
  const facebookUrl = String(formData.get("facebookUrl") ?? "").trim();

  for (const [label, value] of [
    ["Website", websiteUrl],
    ["Instagram", instagramUrl],
    ["Facebook", facebookUrl],
  ] as const) {
    if (!isValidPublicProfileUrl(value)) {
      return { error: `${label} link must start with http:// or https://` };
    }
  }

  let avatarKey = profile.avatar_url;
  const avatar = formData.get("avatar");

  if (avatar instanceof File && avatar.size > 0) {
    if (!avatar.type.startsWith("image/")) {
      return { error: "Profile image must be an image file." };
    }

    if (avatar.size > PROFILE_AVATAR_MAX_MB * 1024 * 1024) {
      return { error: `Profile image must be smaller than ${PROFILE_AVATAR_MAX_MB} MB.` };
    }

    const extension = avatar.name.includes(".") ? avatar.name.split(".").pop()?.toLowerCase() : "jpg";
    const newAvatarKey = `users/${user.id}/avatar/${randomUUID()}.${extension || "jpg"}`;
    const uploadResult = await putStoredObject(newAvatarKey, Buffer.from(await avatar.arrayBuffer()), avatar.type);
    if (!uploadResult) {
      return { error: "Avatar upload is not available until R2 storage is configured." };
    }

    // avatar_url is written by the server only (service role), so a client
    // cannot point it at someone else's file before this replace deletes it.
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return { error: "Supabase is not configured yet." };
    }
    const { error: avatarError } = await admin.from("users").update({ avatar_url: newAvatarKey }).eq("id", user.id);
    if (avatarError) {
      await deleteStoredObject(newAvatarKey);
      return { error: avatarError.message };
    }
    avatarKey = newAvatarKey;

    if (profile.avatar_url && profile.avatar_url !== avatarKey) {
      if (isUserAvatarKey(profile.avatar_url, user.id)) {
        await deleteStoredObject(profile.avatar_url);
      } else {
        reportForeignKey("updatePhotographerProfileAction", { userId: user.id });
      }
    }
  }

  const showOnHomepage = formData.get("showOnHomepage") === "on";
  const publicProfileConsent = formData.get("publicProfileConsent") === "on";
  const publicEmailOnHomepage = formData.get("publicEmailOnHomepage") === "on";
  const rawLocale = String(formData.get("preferredLocale") ?? "");
  const preferredLocale: "en" | "bs" | null =
    rawLocale === "en" || rawLocale === "bs" ? rawLocale : null;

  const { error } = await supabase
    .from("users")
    .update({
      full_name: String(formData.get("fullName") ?? "").trim() || null,
      city: String(formData.get("city") ?? "").trim() || null,
      phone: String(formData.get("phone") ?? "").trim() || null,
      website_url: websiteUrl || null,
      instagram_url: instagramUrl || null,
      facebook_url: facebookUrl || null,
      bio: String(formData.get("bio") ?? "").trim() || null,
      show_on_homepage: showOnHomepage && publicProfileConsent,
      public_profile_consent: publicProfileConsent,
      public_email_on_homepage: publicProfileConsent && showOnHomepage && publicEmailOnHomepage,
      preferred_locale: preferredLocale,
    })
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  // The landing page that lists the spotlight is cached for ten minutes and
  // lives at /en and /bs; "/" only redirects there. Refreshing "/" alone left
  // a photographer who just opted out on the homepage until the cache ran out.
  revalidatePath("/[locale]", "page");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");

  // If the locale preference changed, send the user to the matching profile URL
  // so the UI immediately reflects their choice. ?saved=1 preserves the
  // "Profile saved" confirmation across the redirect.
  if (preferredLocale && preferredLocale !== profile.preferred_locale) {
    const base = preferredLocale === "en" ? "/dashboard/profile" : `/${preferredLocale}/dashboard/profile`;
    redirect(`${base}?saved=1`);
  }

  return { success: "Profile saved." };
}

export async function createGallerySectionAction(
  slug: string,
  _: { error?: string } | undefined | void,
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  try {
    const name = String(formData.get("name") ?? "").trim();
    if (!name) {
      throw new Error("Section name is required.");
    }

    await createGallerySection(user.id, slug, name);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to create section." };
  }

  revalidatePath(`/dashboard/events/${slug}`);
}

export async function renameGallerySectionAction(
  slug: string,
  sectionId: string,
  _: { error?: string } | undefined | void,
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  try {
    const name = String(formData.get("name") ?? "").trim();
    if (!name) {
      throw new Error("Section name is required.");
    }

    await renameGallerySection(user.id, slug, sectionId, name);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to rename section." };
  }

  revalidatePath(`/dashboard/events/${slug}`);
}

export async function deleteGallerySectionAction(slug: string, sectionId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured yet.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await deleteGallerySection(user.id, slug, sectionId);
  revalidatePath(`/dashboard/events/${slug}`);
}

export async function permanentlyDeleteEventAction(slug: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured yet.");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await permanentlyDeleteEventBySlug(user.id, slug);
  revalidatePath("/dashboard");
  redirect("/dashboard?deleted=1");
}

/**
 * Delete an event from the dashboard list without leaving the list.
 *
 * permanentlyDeleteEventAction redirects to /dashboard, which suits the event
 * page (the page being viewed is gone) but would drop a /bs reader onto the
 * English route when used from the list. This one reports back instead, and
 * the list refreshes in place. Ownership is checked inside
 * permanentlyDeleteEventBySlug, which also removes the files from R2.
 */
export async function deleteEventFromListAction(slug: string) {
  const { user } = await getRequiredUser();
  await permanentlyDeleteEventBySlug(user.id, slug);
  revalidatePath("/dashboard");
  revalidatePath("/[locale]/dashboard", "page");
  return { ok: true as const };
}

/**
 * Only the slug and locale are bound. This used to bind the whole event
 * record, and a bound argument is serialised into the page: the locked
 * gallery shipped both PIN hashes (gallery and upload) to anyone holding the
 * link, and a short numeric PIN falls to an offline guess in minutes. The
 * event is now loaded here, and attempts are limited per link and address.
 */
export async function unlockGalleryAction(
  slug: string,
  locale: string,
  _: { error?: string } | undefined | void,
  formData: FormData,
) {
  const pin = String(formData.get("pin") ?? "");
  const event = await getPublicEventBySlug(slug);
  if (!event) {
    return { error: GALLERY_PIN_WRONG };
  }

  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? requestHeaders.get("x-real-ip") ?? "unknown";
  if (
    await isRateLimited(
      `gallery-pin:${slug}:${ip}`,
      GALLERY_UNLOCK_RATE_LIMIT.maxRequests,
      GALLERY_UNLOCK_RATE_LIMIT.windowMs,
      incrementRateLimitCount,
      { failClosed: true },
    )
  ) {
    return { error: GALLERY_PIN_RATE_LIMITED };
  }

  const success = await verifyGalleryPinAndGrantAccess(event, pin);
  if (!success) {
    return { error: GALLERY_PIN_WRONG };
  }

  redirect(`/${locale === "en" ? "en" : "bs"}/gallery/${slug}`);
}

/**
 * Saves the owner's wording for the guest-facing pages. Every listed field is
 * sent; an empty one means "back to the standard text" and is not stored.
 */
export async function updateEventCopyAction(slug: string, formData: FormData) {
  const { user } = await getRequiredUser();
  const event = await getOwnerEventBySlug(user.id, slug);
  if (!event) {
    return { error: "EVENT_NOT_FOUND" as const };
  }
  if (isGalleryClosed(event)) {
    return { error: "EVENT_CLOSED" as const };
  }

  const raw: Record<string, unknown> = {};
  for (const field of COPY_FIELDS) {
    raw[field.key] = formData.get(field.key) ?? "";
  }
  const customCopy = sanitizeCustomCopy(raw);

  // Service role, scoped to the owner checked above: browsers cannot write events.
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { error: "SAVE_FAILED" as const };
  }
  const { error } = await admin
    .from("events")
    .update({ custom_copy: customCopy })
    .eq("id", event.id)
    .eq("owner_user_id", user.id);
  if (error) {
    return { error: "SAVE_FAILED" as const };
  }

  revalidatePath(`/dashboard/events/${slug}/settings`);
  revalidatePath(`/[locale]/dashboard/events/${slug}/settings`, "page");
  return { ok: true as const, saved: Object.keys(customCopy).length };
}
export async function updateEventAction(
  slug: string,
  locale: string,
  _: { error?: string } | undefined | void,
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: "Supabase is not configured yet." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  try {
    const existingEvent = await getOwnerEventBySlug(user.id, slug);
    if (!existingEvent) {
      throw new Error("Event not found.");
    }

    const accountType = await getAccountTypeForUser(supabase, user.id, user.user_metadata?.account_type);
    const eventDate = String(formData.get("eventDate") ?? "") || existingEvent.event_date || "";
    if (!eventDate) {
      throw new Error("EVENT_DATE_REQUIRED");
    }
    // Once guests have sent photos the date is fixed: the upload windows count
    // from it, and moving it is how one gallery would be reused for the next
    // client's event.
    if (existingEvent.event_date && eventDate.slice(0, 10) !== existingEvent.event_date.slice(0, 10)) {
      if (await eventHasGuestUploads(existingEvent.id)) {
        throw new Error("EVENT_DATE_LOCKED");
      }
    }
    const expiresAtInput = String(formData.get("expiresAt") ?? "");
    // A closed gallery is read-only; the one change it takes is a new end date
    // in the future, which reopens it, and an open gallery needs a free slot.
    if (accountType !== "couple" && isGalleryClosed(existingEvent)) {
      const reopensTo = expiresAtInput ? new Date(expiresAtInput) : null;
      if (reopensTo && reopensTo.getTime() <= Date.now()) {
        throw new Error("EVENT_CLOSED");
      }
      const usage = await getAccountUsage(user.id);
      if (usage.remainingEventSlots <= 0) {
        throw new Error(`EVENT_LIMIT:${usage.activeEventLimit}`);
      }
    }
    const coupleMaxAccessEndsAt =
      accountType === "couple"
        ? getCoupleAccessEndsAt({
            created_at: existingEvent.created_at,
            event_date: eventDate || null,
          })
        : undefined;
    const expiresAt =
      accountType === "couple"
        ? validateCoupleExpiry(expiresAtInput || undefined, coupleMaxAccessEndsAt!)
        : expiresAtInput || undefined;

    await updateEvent(user.id, slug, {
      title: String(formData.get("title") ?? ""),
      clientName: String(formData.get("clientName") ?? ""),
      eventDate,
      expiresAt,
      uploadPin: String(formData.get("uploadPin") ?? ""),
      galleryPin: String(formData.get("galleryPin") ?? ""),
      allowGuestUpload: formData.get("allowGuestUpload") === "on",
      allowGuestVideo: formData.get("allowGuestVideo") === "on",
      allowVideoMessages: formData.get("allowVideoMessages") === "on",
      showVideoMessagesInGallery: formData.get("showVideoMessagesInGallery") === "on",
      requireUploadApproval: formData.get("requireUploadApproval") === "on",
      requirePinForUpload: formData.get("requirePinForUpload") === "on",
      requirePinForGallery: formData.get("requirePinForGallery") === "on",
      maxGuestUploadMb: guestUploadLimitFor(accountType, Number(formData.get("maxGuestUploadMb") ?? "250")),
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to update event.",
    };
  }

  revalidatePath(`/dashboard/events/${slug}`);
  // Back to the settings page, in the reader's language: going through the
  // unprefixed URL would bounce via the preferred-locale redirect and drop ?saved.
  // A bound argument travels through the client, so it is checked, not trusted.
  const prefix = locale === "bs" ? "/bs" : "";
  redirect(`${prefix}/dashboard/events/${slug}/settings?saved=1`);
}

/**
 * Check a password without touching the caller's session.
 *
 * signInWithPassword on the request's own client would rewrite the auth
 * cookies as a side effect; a throwaway client that never persists anything
 * answers the only question asked — is this the account's password.
 */
async function passwordIsCorrect(email: string, password: string) {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return false;
  const probe = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  return !error;
}

/**
 * Change the password of the signed-in account.
 *
 * Unlike "forgot password" this needs no email, so it works today, before
 * custom SMTP is in place. The current password is required: without it,
 * anyone sitting at an unlocked, signed-in browser could take the account.
 * Answers in codes (see password-policy.ts) so the form can translate them.
 */
export async function changePasswordAction(
  _: { error?: string; success?: string } | undefined | void,
  formData: FormData,
) {
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  const { user, supabase } = await getRequiredUser();

  if (!passwordMeetsPolicy(password)) {
    return { error: WEAK_PASSWORD };
  }
  if (password !== confirmPassword) {
    return { error: PASSWORD_MISMATCH };
  }
  if (!user.email || !(await passwordIsCorrect(user.email, currentPassword))) {
    return { error: CURRENT_PASSWORD_WRONG };
  }
  if (password === currentPassword) {
    return { error: SAME_PASSWORD };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.code === "same_password" ? SAME_PASSWORD : error.message };
  }

  return { success: PASSWORD_UPDATED };
}
