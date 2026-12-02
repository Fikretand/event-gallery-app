/**
 * Which copy of the event's QR card to use: the draft this browser keeps
 * (autosaved while editing) or the card the owner saved to their account with
 * "Sačuvaj karticu" (works on every device, and is what an order prints when
 * there is no newer local edit). The newer one wins. Pure, so it is tested.
 */

export type SavedCard = { presetId: string; canvas: unknown; savedAt: number };

/** Largest card JSON kept on the server (an uploaded photo makes it big). */
export const SAVED_CARD_MAX_BYTES = 4_000_000;

export function pickCard(
  local: { presetId?: string; canvas?: unknown; savedAt?: number } | null | undefined,
  server: SavedCard | null | undefined,
): { presetId: string; canvas: unknown; source: "local" | "server" } | null {
  const localOk = local?.canvas ? local : null;
  const serverOk = server?.canvas ? server : null;
  if (!localOk && !serverOk) return null;
  if (localOk && serverOk) {
    // A local draft without a time is from before saving existed: treat it
    // as older than anything saved to the account.
    const localAt = localOk.savedAt ?? 0;
    return localAt > serverOk.savedAt
      ? { presetId: localOk.presetId ?? serverOk.presetId, canvas: localOk.canvas, source: "local" }
      : { presetId: serverOk.presetId, canvas: serverOk.canvas, source: "server" };
  }
  if (localOk) return { presetId: localOk.presetId ?? "", canvas: localOk.canvas, source: "local" };
  return { presetId: serverOk!.presetId, canvas: serverOk!.canvas, source: "server" };
}

/** The event row's stored card, if it is well formed. */
export function readSavedCard(raw: unknown, savedAt: string | null | undefined): SavedCard | null {
  if (!raw || typeof raw !== "object" || !savedAt) return null;
  const value = raw as { presetId?: unknown; canvas?: unknown };
  if (!value.canvas || typeof value.canvas !== "object") return null;
  return {
    presetId: typeof value.presetId === "string" ? value.presetId : "",
    canvas: value.canvas,
    savedAt: new Date(savedAt).getTime(),
  };
}
