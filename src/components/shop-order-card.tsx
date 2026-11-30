"use client";

import { useState, useTransition } from "react";

import { placeShopOrderAction, type PlaceOrderState } from "@/lib/shop-actions";
import { CARD_ASPECT, formatKm } from "@/lib/shop-shared";
import { t } from "@/lib/i18n/index";

export type ShopCardProduct = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  stock: number;
  printSize: string | null;
  /** Where the customer's card sits on the photo, in % (left, top, width). */
  place: { left: number; top: number; width: number };
};

export type ShopCardStrings = {
  perPiece: string;
  inStock: string;
  printSize: string;
  withYourCard: string;
  quantity: string;
  note: string;
  notePlaceholder: string;
  order: string;
  ordering: string;
  total: string;
  ordered: string;
  errorQuantity: string;
  errorStock: string;
  errorUnavailable: string;
  errorCard: string;
  errorFailed: string;
};

/**
 * One holder or stand, shown with the customer's own QR card in it, and a
 * small order form. Ordering sends the card as it is now (drawn by the
 * browser, like the card download) so it can be printed for this product.
 */
export function ShopOrderCard({
  product,
  slug,
  cardPreview,
  getCard,
  strings: s,
}: {
  product: ShopCardProduct;
  slug: string;
  /** The customer's card as a small image, or null while it is being drawn. */
  cardPreview: string | null;
  /** Draws the card at print size and returns it as a PNG. */
  getCard: () => Promise<Blob>;
  strings: ShopCardStrings;
}) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [state, setState] = useState<PlaceOrderState>(undefined);
  const [pending, startTransition] = useTransition();

  const errorText =
    state?.error === "quantity"
      ? s.errorQuantity
      : state?.error === "stock"
        ? s.errorStock
        : state?.error === "card"
          ? s.errorCard
          : state?.error === "unavailable" || state?.error === "not_allowed"
            ? s.errorUnavailable
            : state?.error
              ? s.errorFailed
              : null;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      setState(undefined);
      let card: Blob;
      try {
        card = await getCard();
      } catch {
        setState({ error: "card" });
        return;
      }
      const data = new FormData();
      data.set("quantity", String(quantity));
      data.set("note", note);
      data.set("card", card, "kartica.png");
      try {
        setState(await placeShopOrderAction(product.id, slug, data));
      } catch {
        setState({ error: "failed" });
      }
    });
  }

  return (
    <li className="card flex min-w-0 flex-col overflow-hidden">
      <div className="relative aspect-square w-full overflow-hidden bg-paper-2">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : null}
        {cardPreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cardPreview}
            alt=""
            className="absolute object-cover shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
            style={{
              left: `${product.place.left}%`,
              top: `${product.place.top}%`,
              width: `${product.place.width}%`,
              height: `${product.place.width * CARD_ASPECT}%`,
            }}
          />
        ) : null}
        <span className="chip absolute bottom-3 left-3 bg-card">{s.withYourCard}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-semibold text-ink">{product.name}</h3>
          {product.description ? <p className="mt-1 text-sm text-ink-2">{product.description}</p> : null}
          {product.printSize ? <p className="meta mt-1">{t(s.printSize, { size: product.printSize })}</p> : null}
        </div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="num text-lg font-semibold text-ink">{formatKm(product.price)}</span>
          <span className="text-sm text-ink-2">{s.perPiece}</span>
          <span className="meta ml-auto">{t(s.inStock, { count: product.stock })}</span>
        </p>

        {state?.ok ? (
          <p role="status" className="notice notice-success mt-auto">
            {s.ordered}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-auto space-y-3">
            <div className="flex items-end gap-3">
              <label className="flex w-24 flex-col gap-1.5">
                <span className="field-label">{s.quantity}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={product.stock}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.min(product.stock, Number(e.target.value) || 1)))}
                  className="field num"
                />
              </label>
              <p className="num pb-2.5 text-sm text-ink-2">{t(s.total, { total: formatKm(product.price * quantity) })}</p>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">{s.note}</span>
              <textarea
                rows={2}
                maxLength={600}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={s.notePlaceholder}
                className="field min-h-16 py-2.5"
              />
            </label>
            {errorText ? (
              <p role="alert" className="notice notice-error">
                {errorText}
              </p>
            ) : null}
            <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary w-full">
              {pending ? s.ordering : s.order}
            </button>
          </form>
        )}
      </div>
    </li>
  );
}
