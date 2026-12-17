import { NextResponse } from "next/server";

import { ACCEPTED_VIDEO_TYPES, GUEST_UPLOAD_RATE_LIMIT } from "@/lib/constants";
import { buildUploadGrants } from "@/lib/media";
import { computeTrialState, countUserMediaFiles, createGuestUploadSession, getAccountUsage, getEventAccountType, getPublicEventBySlug, incrementRateLimitCount, isEventExpired, isGuestUploadWindowClosed, trialBatchExceeds } from "@/lib/events";
import { subscriptionWindDown, windDownPhase } from "@/lib/plan-rules";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isRateLimited } from "@/lib/rate-limit";
import { hashIp, verifyPin } from "@/lib/security";
import type { UploadRequestFile } from "@/lib/types";
import { validateUploadFiles } from "@/lib/upload-validation";
import { settingsForPurpose, videoMessagesEnabled } from "@/lib/video-messages";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const event = await getPublicEventBySlug(slug);

    if (!event) {
      return NextResponse.json({ error: "Event not found.", code: "EVENT_NOT_FOUND" }, { status: 404 });
    }

    if (event.status === "archived") {
      return NextResponse.json({ error: "This event is archived and no longer accepts uploads.", code: "EVENT_ARCHIVED" }, { status: 410 });
    }

    if (isEventExpired(event)) {
      return NextResponse.json({ error: "This event has expired.", code: "EVENT_EXPIRED" }, { status: 410 });
    }

    const accountType = await getEventAccountType(event.owner_user_id);
    if (isGuestUploadWindowClosed(event, accountType)) {
      return NextResponse.json({ error: "Guest uploads are closed for this event.", code: "UPLOADS_CLOSED" }, { status: 410 });
    }

    if (!event.event_settings?.allow_guest_upload) {
      return NextResponse.json({ error: "Guest uploads are disabled for this event.", code: "UPLOADS_DISABLED" }, { status: 403 });
    }

    const payload = await request.json();
    const files = (payload.files ?? []) as UploadRequestFile[];
    // A video message (one clip, for the hosts) rides the same upload path; its
    // grant gets a key under guest/messages/, which is what marks it at confirm.
    const purpose = payload.purpose === "message" ? "message" : "media";
    if (purpose === "message") {
      if (!videoMessagesEnabled(event.event_settings)) {
        return NextResponse.json({ error: "Video messages are off for this event.", code: "MESSAGES_DISABLED" }, { status: 403 });
      }
      if (files.length !== 1 || !ACCEPTED_VIDEO_TYPES.includes(files[0]?.type)) {
        return NextResponse.json({ error: "A video message is one video.", code: "MESSAGE_INVALID" }, { status: 400 });
      }
      if (!String(payload.guestName ?? "").trim()) {
        return NextResponse.json({ error: "Please add your name to the message.", code: "NAME_REQUIRED" }, { status: 400 });
      }
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";
    const rateLimitKey = `${slug}:${ip}`;

    if (
      await isRateLimited(
        rateLimitKey,
        GUEST_UPLOAD_RATE_LIMIT.maxRequests,
        GUEST_UPLOAD_RATE_LIMIT.windowMs,
        incrementRateLimitCount,
      )
    ) {
      return NextResponse.json({ error: "Too many upload attempts. Please wait a minute and try again.", code: "RATE_LIMITED" }, { status: 429 });
    }

    if (event.event_settings.require_pin_for_upload && !verifyPin(String(payload.pin ?? ""), event.upload_pin_hash)) {
      return NextResponse.json({ error: "Incorrect upload PIN.", code: "WRONG_PIN" }, { status: 403 });
    }

    validateUploadFiles(files, "guest", settingsForPurpose(event.event_settings, purpose));

    // ── Trial + storage enforcement for the event owner ──────────────────────
    // This deliberately runs for every account type. It used to be wrapped in
    // `if (accountType === "photographer")`, which meant a couple's guests were
    // subject to neither the trial nor the storage quota: an unpaid couple could
    // print a QR code and collect photos up to the solo tier's 100 GB, for free,
    // for ever — the entire One Event product given away. A paid couple is
    // unaffected, because computeTrialState returns "none" once the One Event
    // webhook sets subscription_status = "active".
    const adminClient = createSupabaseAdminClient();
    if (adminClient) {
      const [ownerProfile, photosUsed] = await Promise.all([
        adminClient.from("users").select("*").eq("id", event.owner_user_id).maybeSingle().then(r => r.data),
        countUserMediaFiles(event.owner_user_id),
      ]);
      if (ownerProfile) {
        // A photographer whose paid plan ended over 30 days ago: closed, not "trial ended".
        const lapsed = windDownPhase(subscriptionWindDown(ownerProfile));
        if (lapsed === "closed" || lapsed === "purge") {
          return NextResponse.json(
            { error: "This event is closed. Please contact the event organiser.", code: "HOST_PLAN_ENDED" },
            { status: 403 },
          );
        }
        const trial = computeTrialState(ownerProfile.created_at, ownerProfile.plan_tier, photosUsed, ownerProfile.role, ownerProfile.subscription_status, { externalId: ownerProfile.subscription_external_id, endedAt: ownerProfile.subscription_event_at });
        if (trial.status === "expired") {
          return NextResponse.json(
            { error: "The event host's free trial has ended. Please contact the event organiser.", code: "HOST_TRIAL_ENDED" },
            { status: 403 },
          );
        }
        if (trial.status === "active" && photosUsed >= trial.photosLimit) {
          return NextResponse.json(
            { error: "The event host has reached their trial photo limit. Please contact the event organiser.", code: "HOST_TRIAL_LIMIT" },
            { status: 403 },
          );
        }
        if (trial.status === "active" && trialBatchExceeds(photosUsed, files.length, trial.photosLimit)) {
          return NextResponse.json(
            { error: "The event host's trial cannot take this many more photos.", code: "HOST_TRIAL_BATCH_TOO_LARGE" },
            { status: 403 },
          );
        }
      }
    }

    const requestedBytes = files.reduce((sum, file) => sum + Number(file.size ?? 0), 0);
    const usage = await getAccountUsage(event.owner_user_id);
    if (requestedBytes > usage.liveAvailableStorageBytes) {
      return NextResponse.json(
        { error: "This event is out of available storage. Please contact the event organiser.", code: "HOST_STORAGE_FULL" },
        { status: 403 },
      );
    }
    // ─────────────────────────────────────────────────────────────────────────

    const [uploadSession, grants] = await Promise.all([
      createGuestUploadSession({
        eventId: event.id,
        guestName: payload.guestName,
        guestEmail: payload.guestEmail,
        ipHash: hashIp(ip),
      }),
      buildUploadGrants(event, files, "guest", { purpose }),
    ]);

    return NextResponse.json({
      eventId: event.id,
      uploadSessionId: uploadSession.id,
      grants,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to start guest upload." },
      { status: 400 },
    );
  }
}
