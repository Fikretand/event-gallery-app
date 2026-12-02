"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { PhotoIcon } from "@/components/ui/icons";

import { CARD_ASPECT, cardPlacement, formatKm, parseMoney, parseQuantity, roundMoney, type ShopProduct } from "@/lib/shop-shared";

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
  frontUrl,
  extraUrls = [],
  submitLabel,
}: {
  action: Action;
  product?: ShopProduct | null;
  imageUrl?: string | null;
  /** The transparent layer drawn over the customer's card, if any. */
  frontUrl?: string | null;
  /** The product's other photos, in the order customers see them. */
  extraUrls?: { key: string; url: string }[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [bought, setBought] = useState(product ? String(product.purchased_quantity) : "");
  const [paid, setPaid] = useState(amountText(product?.total_paid));
  const [price, setPrice] = useState(amountText(product?.sale_price));

  const fileInput = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ url: string; name: string } | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.url);
  }, [picked]);

  const [cardX, setCardX] = useState(product?.card_x ?? 25);
  const [cardY, setCardY] = useState(product?.card_y ?? 12);
  const [cardW, setCardW] = useState(product?.card_w ?? 50);
  const [cardH, setCardH] = useState(product?.card_h ?? Math.round((product?.card_w ?? 50) * CARD_ASPECT * 2) / 2);
  const place = cardPlacement({ card_x: cardX, card_y: cardY, card_w: cardW, card_h: cardH });
  const [removeFront, setRemoveFront] = useState(false);
  const [pickedFront, setPickedFront] = useState<string | null>(null);
  const front = pickedFront ?? (removeFront ? null : frontUrl ?? null);
  const [newExtras, setNewExtras] = useState<string[]>([]);
  const photo = picked?.url ?? (removeImage ? null : imageUrl ?? null);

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
          placeholder="e.g. Zlatni držač za broj stola"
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
          placeholder="e.g. Metalni držač, visina 8 cm. Idealan za brojeve stolova i kartice s imenima."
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
            placeholder="e.g. 52"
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
            placeholder="e.g. 15,20"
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
            placeholder={product ? undefined : "Empty = all bought"}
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
            placeholder="e.g. 1,50"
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

      <div className="space-y-3">
        <span className="field-label block">Picture</span>
        <div className="flex flex-wrap items-center gap-4">
          {picked || (imageUrl && !removeImage) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={picked?.url ?? imageUrl ?? undefined}
              alt=""
              className="h-28 w-28 rounded-[var(--radius-image)] border border-rule object-cover"
            />
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-[var(--radius-image)] border-2 border-dashed border-rule-2 bg-paper-2 text-sm text-ink-2 hover:border-accent hover:text-ink"
            >
              <PhotoIcon className="h-6 w-6" />
              No picture
            </button>
          )}
          <div className="space-y-2">
            <button type="button" onClick={() => fileInput.current?.click()} className="btn btn-secondary">
              <PhotoIcon className="h-4 w-4" />
              {picked || imageUrl ? "Choose another picture" : "Add picture"}
            </button>
            {picked ? <p className="meta max-w-64 truncate">{picked.name}</p> : null}
            <p className="field-hint">The photo the customer&apos;s card is drawn on (a straight-on shot). JPG, PNG or WebP up to 5 MB, resized to 1024 px.</p>
          </div>
        </div>
        <input
          ref={fileInput}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            setPicked(file ? { url: URL.createObjectURL(file), name: file.name } : null);
            if (file) setRemoveImage(false);
          }}
        />
        {imageUrl && !picked ? (
          <label className="check-row">
            <input
              type="checkbox"
              name="removeImage"
              checked={removeImage}
              onChange={(e) => setRemoveImage(e.target.checked)}
              className="size-4"
            />
            Remove the picture
          </label>
        ) : null}
      </div>

      <fieldset className="space-y-3">
        <legend className="field-label">Customer&apos;s card on the photo</legend>
        <p className="field-hint">
          Customers see this product with their own QR card drawn on the photo, here. Move the box onto the spot where the card sits in the holder.
        </p>
        <div className="grid gap-5 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)] sm:items-start">
          <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-image)] border border-rule bg-paper-2">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted">Add a picture first</span>
            )}
            <span
              aria-hidden="true"
              className="absolute flex items-center justify-center border-2 border-accent bg-card/90 text-xs font-semibold text-accent shadow-sm"
              style={{
                left: `${place.left}%`,
                top: `${place.top}%`,
                width: `${place.width}%`,
                height: `${place.height}%`,
              }}
            >
              Card
            </span>
            {front ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={front} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="space-y-3">
            {([
              ["cardX", "From the left", cardX, setCardX],
              ["cardY", "From the top", cardY, setCardY],
              ["cardW", "Card width", cardW, setCardW],
              ["cardH", "Card height", cardH, setCardH],
            ] as const).map(([name, label, value, set]) => (
              <label key={name} className="flex flex-col gap-1">
                <span className="flex justify-between text-sm text-ink-2">
                  {label}
                  <span className="num">{Math.round(value)}%</span>
                </span>
                <input
                  type="range"
                  name={name}
                  min={name === "cardW" || name === "cardH" ? 5 : 0}
                  max={100}
                  step={0.5}
                  value={value}
                  onChange={(e) => set(Number(e.target.value))}
                  className="w-full accent-[var(--color-accent)]"
                />
              </label>
            ))}
            <div className="space-y-1.5">
              <span className="field-label block">Front layer (optional)</span>
              <input
                name="frontImage"
                type="file"
                accept="image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setPickedFront(file ? URL.createObjectURL(file) : null);
                  if (file) setRemoveFront(false);
                }}
                className="block text-sm text-ink-2"
              />
              <span className="field-hint block">
                A transparent PNG the same size as the photo, holding only what stands in front of the card (a ring, a clip, a wooden base). It is drawn over the customer&apos;s card.
              </span>
              {frontUrl && !pickedFront ? (
                <label className="check-row">
                  <input type="checkbox" name="removeFront" checked={removeFront} onChange={(e) => setRemoveFront(e.target.checked)} className="size-4" />
                  Remove the front layer
                </label>
              ) : null}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">Printed card size (optional)</span>
              <input name="printSize" maxLength={40} defaultValue={product?.print_size ?? ""} placeholder="e.g. 10 × 15 cm" className="field" />
              <span className="field-hint">Shown to the customer and on the order, so you print the right size.</span>
            </label>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="field-label">More photos</legend>
        <p className="field-hint">
          Customers see the first one before the photo with their card, the rest after it (e.g. &quot;Vaš dizajn ovdje&quot;, then sizes). Up to 8.
        </p>
        {extraUrls.length > 0 ? (
          <ul className="flex flex-wrap gap-3">
            {extraUrls.map((extra, index) => (
              <li key={extra.key} className="space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={extra.url} alt="" className="h-24 w-24 rounded-[var(--radius-inner)] border border-rule object-cover" />
                <label className="flex items-center gap-1.5 text-xs text-ink-2">
                  <input type="checkbox" name="removeExtra" value={extra.key} className="size-3.5" />
                  Remove #{index + 1}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          name="extraImages"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setNewExtras(Array.from(e.target.files ?? []).map((file) => file.name))}
          className="block text-sm text-ink-2"
        />
        {newExtras.length > 0 ? <p className="meta">Adding: {newExtras.join(", ")}</p> : null}
      </fieldset>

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
