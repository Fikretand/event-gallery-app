"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ShopOrderCard, type ShopCardProduct, type ShopCardStrings, type ShopCheckoutSetup } from "@/components/shop-order-card";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { useEventCard } from "@/components/use-event-card";
import type { CardContext } from "@/lib/qr-card-editor/render";
import type { SavedCard } from "@/lib/qr-card-editor/saved-card";

/** The stands and holders a paying customer can order with this card in them. */
export type CardShop = {
  title: string;
  body: string;
  products: ShopCardProduct[];
  strings: ShopCardStrings;
  checkout: ShopCheckoutSetup;
  /** Shown after returning from a card payment (?paid=1). */
  paidThanks: string;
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

  /** The card at print size (A4 at 150 DPI), the same image the PNG download starts from. */
  async function cardForOrder(): Promise<Blob> {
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
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shop.products.map((product) => (
            <ShopOrderCard
              key={product.id}
              product={product}
              slug={slug}
              cardPreview={preview}
              cardEdge={cardEdge}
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
