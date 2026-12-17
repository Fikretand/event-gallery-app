"use server";

import { revalidatePath } from "next/cache";

import { getRequiredUser } from "@/lib/auth";
import { getOwnerEventBySlug } from "@/lib/events";
import { isGalleryClosed } from "@/lib/plan-rules";
import { SAVED_CARD_MAX_BYTES } from "@/lib/qr-card-editor/saved-card";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * "Sačuvaj karticu": keep the event's QR card on the owner's account, so it
 * opens on any device and an order prints it. Only the event's owner can save
 * it; the write goes through the service role, scoped to that owner.
 */
export async function saveQrCardAction(slug: string, json: string): Promise<{ ok?: boolean; savedAt?: number; error?: string }> {
  const { user } = await getRequiredUser();
  const event = await getOwnerEventBySlug(user.id, slug);
  if (!event) return { error: "not_found" };
  // A closed gallery is read-only; its QR card has nothing left to collect.
  if (isGalleryClosed(event)) return { error: "closed" };
  if (json.length > SAVED_CARD_MAX_BYTES) return { error: "too_big" };

  let card: { presetId?: unknown; canvas?: unknown };
  try {
    card = JSON.parse(json);
  } catch {
    return { error: "invalid" };
  }
  if (!card || typeof card !== "object" || !card.canvas || typeof card.canvas !== "object") return { error: "invalid" };

  const admin = createSupabaseAdminClient();
  if (!admin) return { error: "unavailable" };
  const savedAt = new Date();
  const { error } = await admin
    .from("events")
    .update({
      qr_card: { presetId: typeof card.presetId === "string" ? card.presetId.slice(0, 60) : "", canvas: card.canvas },
      qr_card_saved_at: savedAt.toISOString(),
    })
    .eq("id", event.id)
    .eq("owner_user_id", user.id);
  if (error) {
    console.error("[qr-card] save failed", error.message);
    return { error: "failed" };
  }
  revalidatePath("/", "layout");
  return { ok: true, savedAt: savedAt.getTime() };
}
