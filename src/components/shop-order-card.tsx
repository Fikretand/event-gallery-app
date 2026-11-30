"use client";

import { useActionState, useState } from "react";

import { placeShopOrderAction, type PlaceOrderState } from "@/lib/shop-actions";
import { formatKm } from "@/lib/shop-shared";
import { t } from "@/lib/i18n/index";

export type ShopCardProduct = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  stock: number;
};

export type ShopCardStrings = {
  perPiece: string;
  inStock: string;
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
  errorFailed: string;
};

/** One product a customer can order: picture, price, stock, and a small order form. */
export function ShopOrderCard({ product, strings: s }: { product: ShopCardProduct; strings: ShopCardStrings }) {
  const [state, formAction, pending] = useActionState<PlaceOrderState, FormData>(
    placeShopOrderAction.bind(null, product.id),
    undefined,
  );
  const [quantity, setQuantity] = useState(1);

  const errorText =
    state?.error === "quantity"
      ? s.errorQuantity
      : state?.error === "stock"
        ? s.errorStock
        : state?.error === "unavailable" || state?.error === "not_allowed"
          ? s.errorUnavailable
          : state?.error
            ? s.errorFailed
            : null;

  return (
    <li className="card flex min-w-0 flex-col overflow-hidden">
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrl} alt="" loading="lazy" className="aspect-square w-full bg-paper-2 object-cover" />
      ) : (
        <div className="aspect-square w-full bg-paper-2" aria-hidden="true" />
      )}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-semibold text-ink">{product.name}</h3>
          {product.description ? <p className="mt-1 text-sm text-ink-2">{product.description}</p> : null}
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
          <form action={formAction} className="mt-auto space-y-3">
            <div className="flex items-end gap-3">
              <label className="flex w-24 flex-col gap-1.5">
                <span className="field-label">{s.quantity}</span>
                <input
                  name="quantity"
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
              <textarea name="note" rows={2} maxLength={600} placeholder={s.notePlaceholder} className="field min-h-16 py-2.5" />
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
