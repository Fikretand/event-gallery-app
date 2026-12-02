import { PDFDocument, rgb } from "pdf-lib";
import sharp from "sharp";

import { edgeColor } from "@/lib/shop-shared";

/**
 * Print files for shop orders: the customer's card as a PDF page the size it
 * is printed at for the product (e.g. "10 × 15 cm"), or A4 when the product
 * names no size. The card keeps its proportions and is centred on the page.
 */

const POINTS_PER_CM = 72 / 2.54;
const A4_CM = { width: 21, height: 29.7 };

/**
 * "10 × 15 cm", "10x15", "10,5 x 14.8 cm", "A6", "A5", "A4" → width and
 * height in cm, portrait. Null for anything else (the PDF then uses A4).
 */
export function parsePrintSizeCm(raw: string | null | undefined): { width: number; height: number } | null {
  if (!raw) return null;
  const text = raw.trim().toLowerCase();
  const paper: Record<string, [number, number]> = { a7: [7.4, 10.5], a6: [10.5, 14.8], a5: [14.8, 21], a4: [21, 29.7] };
  const named = /^(a[4-7])\b/.exec(text);
  if (named && paper[named[1]]) {
    const [width, height] = paper[named[1]];
    return { width, height };
  }
  const m = /^(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:x|×|\*)\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*(cm)?$/.exec(text);
  if (!m) return null;
  const a = Number(m[1].replace(",", "."));
  const b = Number(m[2].replace(",", "."));
  if (!(a >= 2 && b >= 2 && a <= 42 && b <= 42)) return null;
  return { width: Math.min(a, b), height: Math.max(a, b) };
}

/** One PDF page at the print size with the card PNG fitted inside it. */
export async function cardPrintPdf(png: Buffer, printSize: string | null | undefined): Promise<Buffer> {
  const size = parsePrintSizeCm(printSize) ?? A4_CM;
  const pageW = size.width * POINTS_PER_CM;
  const pageH = size.height * POINTS_PER_CM;

  const pdf = await PDFDocument.create();
  pdf.setTitle("Confetti kartica");
  const page = pdf.addPage([pageW, pageH]);
  // Fill the page with the card's edge colour first, so a card that does not
  // match the page's proportions prints edge to edge without paper strips.
  const small = await sharp(png).resize(124).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hex = edgeColor(small.data, small.info.width, small.info.height, 2);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(r, g, b) });
  const image = await pdf.embedPng(png);
  const scale = Math.min(pageW / image.width, pageH / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  page.drawImage(image, { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h });
  return Buffer.from(await pdf.save());
}
