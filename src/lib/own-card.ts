import { edgeColor } from "@/lib/shop-shared";

/**
 * A card the customer designed elsewhere (Canva, Photoshop…) and uploads on
 * the stands page instead of the editor's card. Everything happens in the
 * browser: the picture is drawn once at print size for the order and once
 * small for the stand previews. The server re-encodes it again with sharp.
 */

export const OWN_CARD_TYPES = ["image/png", "image/jpeg", "image/webp"];
/** What a phone or Canva export can be; the order itself stays under the 5 MB action limit. */
export const OWN_CARD_MAX_BYTES = 25 * 1024 * 1024;
/** Longest side sent with the order (A4 at 300 DPI is 2480 × 3508; the server keeps ≤ 2480). */
const PRINT_SIDE = 2480;
const PREVIEW_SIDE = 744;
const ORDER_MAX_BYTES = 4.8 * 1024 * 1024;

export type OwnCard = { preview: string; edge: string; blob: Blob; name: string };

export type OwnCardError = "type" | "read";

export function checkOwnCardFile(file: { type: string; size: number }): OwnCardError | null {
  if (!OWN_CARD_TYPES.includes(file.type)) return "type";
  if (file.size === 0 || file.size > OWN_CARD_MAX_BYTES) return "type";
  return null;
}

function drawScaled(img: CanvasImageSource & { width: number; height: number }, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  // A transparent PNG prints on white paper.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))), type, quality),
  );
}

export async function readOwnCard(file: File): Promise<OwnCard> {
  const bitmap = await createImageBitmap(file);
  try {
    const print = drawScaled(bitmap, PRINT_SIDE);
    let blob = await toBlob(print.canvas, "image/png");
    if (blob.size > ORDER_MAX_BYTES) blob = await toBlob(print.canvas, "image/jpeg", 0.92);
    if (blob.size > ORDER_MAX_BYTES) blob = await toBlob(print.canvas, "image/jpeg", 0.8);

    const small = drawScaled(bitmap, PREVIEW_SIDE);
    const preview = small.canvas.toDataURL("image/jpeg", 0.9);
    const { width, height } = small.canvas;
    const edge = edgeColor(small.ctx.getImageData(0, 0, width, height).data, width, height, 3);
    return { preview, edge, blob, name: file.name };
  } finally {
    bitmap.close();
  }
}
