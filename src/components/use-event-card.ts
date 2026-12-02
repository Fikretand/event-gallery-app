"use client";

import { useEffect, useState } from "react";

import { CARD_PRESETS } from "@/lib/qr-card-editor/presets";
import { readDraft, renderCardImage, type CardContext } from "@/lib/qr-card-editor/render";
import { pickCard, type SavedCard } from "@/lib/qr-card-editor/saved-card";
import { edgeColor } from "@/lib/shop-shared";

/** The colour along the rendered card's edge (see edgeColor), read from a small copy. */
async function cardEdgeColor(url: string): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = 124, h = Math.round((img.naturalHeight / img.naturalWidth) * w);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(img, 0, 0, w, h);
  return edgeColor(ctx.getImageData(0, 0, w, h).data, w, h, 2);
}

/**
 * The event's QR card as the owner has it now: this browser's draft or the
 * card saved to the account, whichever is newer, else the first template.
 * Gives a preview image, its edge colour, where it came from, and a way to
 * draw it at any size (downloads, orders).
 */
export function useEventCard(slug: string, card: CardContext, savedCard: SavedCard | null | undefined) {
  const [preview, setPreview] = useState<string | null>(null);
  const [cardEdge, setCardEdge] = useState<string | null>(null);
  const [source, setSource] = useState<"local" | "server" | "template" | null>(null);
  const [failed, setFailed] = useState(false);

  const current = () => pickCard(readDraft(slug), savedCard);
  const render = (scale: number) => {
    const chosen = current();
    return renderCardImage(chosen ? { json: chosen.canvas } : { preset: CARD_PRESETS[0] }, card, scale);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const chosen = current();
      if (!cancelled) setSource(chosen ? chosen.source : "template");
      try {
        const url = await render(0.6);
        if (cancelled) return;
        setPreview(url);
        setCardEdge(await cardEdgeColor(url).catch(() => null));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Rendered once per visit; the card's inputs do not change on these pages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  return { preview, cardEdge, source, failed, render };
}
