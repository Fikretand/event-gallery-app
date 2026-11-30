"use client";

import { useActionState, useState } from "react";

import { formatKm, parseMoney, parseQuantity, roundMoney, type ShopProduct } from "@/lib/shop-shared";

type Action = (state: { error?: string } | undefined, formData: FormData) => Promise<{ error?: string } | undefined>;

/** "15.2" → "15,20" for an amount field. */
function amountText(value: number | undefined) {
  if (value === undefined) return "";
  return roundMoney(value).toFixed(2).replace(".", ",");
}

/**
 * One product in stock: the picture, what was bought and for how much, what is
 * left, and the price customers pay per piece. Cost per piece and margin are
 * worked out live while typing.
 */
export function ProductForm({
  action,
  product,
  imageUrl,
  submitLabel,
}: {
  action: Action;
  product?: ShopProduct | null;
  imageUrl?: string | null;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [bought, setBought] = useState(product ? String(product.purchased_quantity) : "");
  const [paid, setPaid] = useState(amountText(product?.total_paid));
  const [price, setPrice] = useState(amountText(product?.sale_price));

  const qty = parseQuantity(bought);
  const total = parseMoney(paid);
  const sale = parseMoney(price);
  const cost = qty && total !== null ? roundMoney(total / qty) : null;
  const margin = cost !== null && sale !== null ? roundMoney(sale - cost) : null;

  return (
    <form action={formAction} className="card max-w-3xl space-y-5 p-6">
      <label className="flex flex-col gap-2">
        <span className="field-label">Product name</span>
        <input
          name="name"
          required
          maxLength={160}
          defaultValue={product?.name}
          placeholder="Zlatni držač za broj stola"
          className="field"
        />
        <span className="field-hint">Customers see this name (write it in Bosnian).</span>
      </label>

      <label className="flex flex-col gap-2">
        <span className="field-label">Description (optional)</span>
        <textarea
          name="description"
          maxLength={800}
          rows={3}
          defaultValue={product?.description ?? ""}
          placeholder="Metalni držač, visina 8 cm. Idealan za brojeve stolova i kartice s imenima."
          className="field min-h-24 py-3"
        />
      </label>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="field-label">Pieces bought</span>
          <input
            name="purchasedQuantity"
            inputMode="numeric"
            required
            value={bought}
            onChange={(e) => setBought(e.target.value)}
            placeholder="52"
            className="field num"
          />
          <span className="field-hint">Single pieces, not packs: 2 packs of 26 is 52.</span>
        </label>
        <label className="flex flex-col gap-2">
          <span className="field-label">Total paid (KM)</span>
          <input
            name="totalPaid"
            inputMode="decimal"
            required
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
            placeholder="15,20"
            className="field num"
          />
          <span className="field-hint">What the whole purchase cost, shipping share included.</span>
        </label>
        <label className="flex flex-col gap-2">
          <span className="field-label">Pieces in stock</span>
          <input
            name="stockQuantity"
            inputMode="numeric"
            defaultValue={product ? String(product.stock_quantity) : ""}
            placeholder={product ? undefined : "Same as bought"}
            className="field num"
          />
          <span className="field-hint">
            {product ? "Confirming an order takes pieces out; cancelling puts them back." : "Empty: everything bought."}
          </span>
        </label>
        <label className="flex flex-col gap-2">
          <span className="field-label">Sale price per piece (KM)</span>
          <input
            name="salePrice"
            inputMode="decimal"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="1,50"
            className="field num"
          />
        </label>
      </div>

      <div className="well flex flex-wrap gap-x-8 gap-y-2 px-5 py-4 text-sm">
        <p>
          <span className="text-ink-2">Cost per piece </span>
          <span className="num font-semibold text-ink">{cost !== null ? formatKm(cost) : "–"}</span>
        </p>
        <p>
          <span className="text-ink-2">Profit per piece </span>
          <span className={`num font-semibold ${margin !== null && margin < 0 ? "text-error" : "text-ink"}`}>
            {margin !== null ? formatKm(margin) : "–"}
          </span>
        </p>
        <p>
          <span className="text-ink-2">Profit if all sell </span>
          <span className="num font-semibold text-ink">
            {margin !== null && qty ? formatKm(margin * qty) : "–"}
          </span>
        </p>
      </div>

      <div className="space-y-2">
        <span className="field-label block">Picture</span>
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-32 w-auto rounded-[var(--radius-image)] border border-rule object-cover" />
        ) : null}
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="block text-sm text-ink-2" />
        <span className="field-hint block">JPG, PNG or WebP up to 5 MB; it is resized to 900 px.</span>
        {imageUrl ? (
          <label className="check-row">
            <input type="checkbox" name="removeImage" className="size-4" />
            Remove the picture
          </label>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="check-row">
          <input type="checkbox" name="isActive" defaultChecked={product ? product.is_active : true} className="size-4" />
          Show to customers
        </label>
        <label className="flex flex-col gap-2">
          <span className="field-label">Order</span>
          <input name="sortOrder" type="number" defaultValue={product?.sort_order ?? 0} className="field" />
          <span className="field-hint">Place in the customers&apos; list; lower comes first.</span>
        </label>
      </div>

      {state?.error ? (
        <p role="alert" className="notice notice-error">
          {state.error}
        </p>
      ) : null}

      <div className="flex justify-end border-t border-rule pt-5">
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
