"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

import { ShopOrderCard, type ShopCardProduct, type ShopCardStrings, type ShopCheckoutSetup } from "@/components/shop-order-card";
import { ArrowLeftIcon, PhotoIcon } from "@/components/ui/icons";
import { useEventCard } from "@/components/use-event-card";
import type { CardContext } from "@/lib/qr-card-editor/render";
import type { SavedCard } from "@/lib/qr-card-editor/saved-card";
import { OWN_CARD_TYPES, checkOwnCardFile, readOwnCard, type OwnCard, type OwnCardError } from "@/lib/own-card";
import type { Dict } from "@/lib/i18n/index";

/** The stands and holders a paying customer can order with this card in them. */
export type CardShop = {
  title: string;
  body: string;
  products: ShopCardProduct[];
  strings: ShopCardStrings;
  checkout: ShopCheckoutSetup;
  /** Shown after returning from a card payment (?paid=1). */
  paidThanks: string;
  ownCard: Dict["shop"]["ownCard"];
  myOrders: { title: string; items: { id: string; label: string; status: string; tone: "new" | "done" | "off" }[] };
};

/**
 * The event's own stands page: every stand with the owner's current QR card
 * drawn in it, an order form for each, and the orders already sent for this
 * event. Reached from the QR card page's "Pogledaj karticu na stalku".
 */
export function CardStands({
  slug,
  card,
  savedCard,
  shop,
  backHref,
  backLabel,
}: {
  slug: string;
  card: CardContext;
  savedCard: SavedCard | null;
  shop: CardShop;
  backHref: string;
  backLabel: string;
}) {
  const { preview, cardEdge, render } = useEventCard(slug, card, savedCard);
  const justPaid = useSearchParams()?.get("paid") === "1";
  const o = shop.ownCard;
  // A card designed elsewhere (Canva…), uploaded here for this visit only.
  const [ownCard, setOwnCard] = useState<OwnCard | null>(null);
  const [useOwn, setUseOwn] = useState(false);
  const [reading, setReading] = useState(false);
  const [ownError, setOwnError] = useState<OwnCardError | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const showOwn = useOwn && ownCard !== null;

  async function pickFile(file: File | undefined) {
    if (!file) return;
    const bad = checkOwnCardFile(file);
    if (bad) {
      setOwnError(bad);
      return;
    }
    setOwnError(null);
    setReading(true);
    try {
      setOwnCard(await readOwnCard(file));
      setUseOwn(true);
    } catch {
      setOwnError("read");
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /** The card at print size: the uploaded design, or the editor's card at A4 150 DPI. */
  async function cardForOrder(): Promise<Blob> {
    if (showOwn && ownCard) return ownCard.blob;
    const url = await render(1);
    return (await fetch(url)).blob();
  }

  return (
    <section>
      <Link href={backHref} className="btn btn-sm btn-quiet -ml-3">
        <ArrowLeftIcon className="h-4 w-4" />
        {backLabel}
      </Link>
      <h2 className="app-section-title mt-2 text-ink">{shop.title}</h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-ink-2">{shop.body}</p>
      {justPaid ? (
        <p role="status" className="notice notice-success mt-4 max-w-2xl">
          {shop.paidThanks}
        </p>
      ) : null}

      {shop.products.length > 0 ? (
        <div className="card mt-5 max-w-3xl p-4 sm:p-5">
          <h3 className="font-semibold text-ink">{o.title}</h3>
          <div role="radiogroup" aria-label={o.title} className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={!showOwn}
              onClick={() => setUseOwn(false)}
              className={`btn btn-sm ${!showOwn ? "btn-ink" : "btn-secondary"}`}
            >
              {o.fromEditor}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={showOwn}
              onClick={() => (ownCard ? setUseOwn(true) : fileRef.current?.click())}
              className={`btn btn-sm ${showOwn ? "btn-ink" : "btn-secondary"}`}
            >
              {o.fromUpload}
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            {ownCard ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ownCard.preview} alt="" className="h-28 w-auto rounded-[var(--radius-image)] border border-rule bg-paper-3 object-contain" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="max-w-[60ch] text-sm leading-6 text-ink-2">{showOwn ? o.usingUpload : o.hint}</p>
              <p className="mt-1 max-w-[60ch] text-sm leading-6 text-ink-2">{o.qrReminder}</p>
              <input
                ref={fileRef}
                type="file"
                accept={OWN_CARD_TYPES.join(",")}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={reading}
                aria-busy={reading}
                className="btn btn-sm btn-secondary mt-3"
              >
                <PhotoIcon className="h-4 w-4" />
                {reading ? o.reading : ownCard ? o.change : o.upload}
              </button>
              {ownError ? (
                <p role="alert" className="notice notice-error mt-3">
                  {ownError === "type" ? o.errorType : o.errorRead}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {shop.products.length > 0 ? (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shop.products.map((product) => (
            <ShopOrderCard
              key={product.id}
              product={product}
              slug={slug}
              cardPreview={showOwn ? ownCard.preview : preview}
              cardEdge={showOwn ? ownCard.edge : cardEdge}
              getCard={cardForOrder}
              checkout={shop.checkout}
              strings={shop.strings}
            />
          ))}
        </ul>
      ) : null}

      {shop.myOrders.items.length > 0 ? (
        <div className="mt-8">
          <h3 className="font-semibold text-ink">{shop.myOrders.title}</h3>
          <ul className="mt-2 border-t border-rule">
            {shop.myOrders.items.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-rule py-3 text-sm">
                <span className="text-ink">{order.label}</span>
                <span className={`chip ${order.tone === "new" ? "chip-warning" : order.tone === "done" ? "chip-moss" : ""}`}>
                  {order.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
