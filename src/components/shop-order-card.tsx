"use client";

import { useState, useTransition } from "react";

import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { WhopCheckoutDialog, type CheckoutDialogStrings } from "@/components/whop-checkout-dialog";
import { placeShopOrderAction, type PlaceOrderState } from "@/lib/shop-actions";
import { SHIPPING_FEE_KM, formatKm, gallerySlides, orderTotal, type Delivery, type PaymentMethod } from "@/lib/shop-shared";
import { t } from "@/lib/i18n/index";

export type ShopCardProduct = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Transparent layer over the card: the part of the holder that stands in front of it. */
  frontUrl: string | null;
  /** Other photos: the first shows before the card photo, the rest after it. */
  extraUrls: string[];
  price: number;
  stock: number;
  printSize: string | null;
  /** Where the customer's card sits on the main photo, in % of the photo. */
  place: { left: number; top: number; width: number; height: number };
};

export type ShopCardStrings = {
  perPiece: string;
  inStock: string;
  printSize: string;
  withYourCard: string;
  photoOf: string;
  previousPhoto: string;
  nextPhoto: string;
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
  continue: string;
  back: string;
  deliveryTitle: string;
  shipName: string;
  shipPhone: string;
  shipAddress: string;
  shipCity: string;
  shipPostal: string;
  payTitle: string;
  payCod: string;
  payCodHint: string;
  payCard: string;
  payCardHint: string;
  pieces: string;
  delivery: string;
  toPay: string;
  orderCod: string;
  orderCard: string;
  errorDelivery: string;
  errorPayment: string;
  orderedCod: string;
  paidThanks: string;
};

/** What the customer is asked for at checkout, filled from their profile. */
export type ShopCheckoutSetup = {
  delivery: Delivery;
  /** Card payment through Whop is set up on this server. */
  cardPayment: boolean;
  buyerEmail?: string;
  dialog: CheckoutDialogStrings;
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
  cardEdge,
  getCard,
  checkout,
  strings: s,
}: {
  product: ShopCardProduct;
  slug: string;
  /** The customer's card as a small image, or null while it is being drawn. */
  cardPreview: string | null;
  /** The colour along the card's edge; fills the spot around the card. */
  cardEdge?: string | null;
  /** Draws the card at print size and returns it as a PNG. */
  getCard: () => Promise<Blob>;
  checkout: ShopCheckoutSetup;
  strings: ShopCardStrings;
}) {
  const [quantity, setQuantity] = useState(1);
  const { slides, cardSlide } = gallerySlides(product.imageUrl, product.extraUrls);
  const [slide, setSlide] = useState(0);
  const current = slides[slide] ?? null;
  const showsCard = slide === cardSlide;
  const go = (step: number) => setSlide((index) => (index + step + slides.length) % Math.max(slides.length, 1));
  const [note, setNote] = useState("");
  const [state, setState] = useState<PlaceOrderState>(undefined);
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState<"pieces" | "checkout">("pieces");
  const [delivery, setDelivery] = useState<Delivery>(checkout.delivery);
  const [method, setMethod] = useState<PaymentMethod>(checkout.cardPayment ? "whop" : "cod");
  const [session, setSession] = useState<NonNullable<PlaceOrderState>["checkout"] | null>(null);
  const total = orderTotal({ unit_price: product.price, quantity, shipping_fee: SHIPPING_FEE_KM });
  const fieldLabel: Record<keyof Delivery, string> = {
    name: s.shipName,
    phone: s.shipPhone,
    address: s.shipAddress,
    city: s.shipCity,
    postal: s.shipPostal,
  };

  const errorText =
    state?.error === "quantity"
      ? s.errorQuantity
      : state?.error === "stock"
        ? s.errorStock
        : state?.error === "card"
          ? s.errorCard
          : state?.error === "unavailable" || state?.error === "not_allowed"
            ? s.errorUnavailable
            : state?.error === "delivery"
              ? t(s.errorDelivery, { field: fieldLabel[(state.field as keyof Delivery) ?? "name"] ?? s.shipName })
              : state?.error === "payment_failed" || state?.error === "payment_unavailable"
                ? s.errorPayment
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
      data.set("paymentMethod", method);
      data.set("shipName", delivery.name);
      data.set("shipPhone", delivery.phone);
      data.set("shipAddress", delivery.address);
      data.set("shipCity", delivery.city);
      data.set("shipPostal", delivery.postal);
      try {
        const result = await placeShopOrderAction(product.id, slug, data);
        setState(result);
        if (result?.checkout) setSession(result.checkout);
      } catch {
        setState({ error: "failed" });
      }
    });
  }

  return (
    <li className="card flex min-w-0 flex-col overflow-hidden">
      <div className="relative aspect-square w-full overflow-hidden bg-paper-2">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : null}
        {showsCard && cardPreview ? (
          // The card keeps its proportions inside the photographed card; the
          // rest of the spot takes the card's own edge colour, as it is printed.
          <span
            className="absolute flex items-center justify-center overflow-hidden"
            style={{
              left: `${product.place.left}%`,
              top: `${product.place.top}%`,
              width: `${product.place.width}%`,
              height: `${product.place.height}%`,
              backgroundColor: cardEdge ?? "var(--color-paper)",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cardPreview} alt="" className="h-full w-full object-contain" />
          </span>
        ) : null}
        {showsCard && cardPreview && current ? (
          // The photo's own light and shadow on the blank card, multiplied over
          // the customer's card, so it reads as photographed in the stand.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80 mix-blend-multiply"
            style={{
              clipPath: `inset(${product.place.top}% ${100 - product.place.left - product.place.width}% ${100 - product.place.top - product.place.height}% ${product.place.left}%)`,
            }}
          />
        ) : null}
        {showsCard && product.frontUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.frontUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
        ) : null}
        {showsCard ? <span className="chip absolute bottom-3 left-3 bg-card">{s.withYourCard}</span> : null}
        {slides.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={s.previousPhoto}
              className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink shadow-sm hover:bg-card"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={s.nextPhoto}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink shadow-sm hover:bg-card"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
            <div className="absolute bottom-3 right-3 flex gap-1.5">
              {slides.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setSlide(index)}
                  aria-label={t(s.photoOf, { n: index + 1, total: slides.length })}
                  aria-current={index === slide ? "true" : undefined}
                  className={`h-2.5 w-2.5 rounded-full ring-1 ring-ink/20 ${index === slide ? "bg-accent" : "bg-card/90"}`}
                />
              ))}
            </div>
          </>
        ) : null}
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

        {state?.ok && !state.checkout ? (
          <p role="status" className="notice notice-success mt-auto">
            {s.orderedCod}
          </p>
        ) : state?.ok && state.checkout && !session ? (
          <p role="status" className="notice mt-auto">
            {s.paidThanks}
          </p>
        ) : step === "pieces" ? (
          <div className="mt-auto space-y-3">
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
            <button type="button" onClick={() => setStep("checkout")} className="btn btn-primary w-full">
              {s.order}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-auto space-y-4">
            <fieldset className="space-y-2.5">
              <legend className="field-label">{s.deliveryTitle}</legend>
              {(["name", "phone", "address", "city", "postal"] as const).map((key) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="text-sm text-ink-2">{fieldLabel[key]}</span>
                  <input
                    value={delivery[key]}
                    onChange={(e) => setDelivery((current) => ({ ...current, [key]: e.target.value }))}
                    required={key !== "postal"}
                    inputMode={key === "phone" ? "tel" : key === "postal" ? "numeric" : undefined}
                    autoComplete={
                      key === "name" ? "name" : key === "phone" ? "tel" : key === "address" ? "street-address" : key === "city" ? "address-level2" : "postal-code"
                    }
                    className="field"
                  />
                </label>
              ))}
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="field-label">{s.payTitle}</legend>
              {checkout.cardPayment ? (
                <label className="check-row items-start">
                  <input type="radio" name={`pay-${product.id}`} checked={method === "whop"} onChange={() => setMethod("whop")} className="mt-1 size-4" />
                  <span>
                    <span className="block font-semibold text-ink">{s.payCard}</span>
                    <span className="block text-sm text-ink-2">{s.payCardHint}</span>
                  </span>
                </label>
              ) : null}
              <label className="check-row items-start">
                <input type="radio" name={`pay-${product.id}`} checked={method === "cod"} onChange={() => setMethod("cod")} className="mt-1 size-4" />
                <span>
                  <span className="block font-semibold text-ink">{s.payCod}</span>
                  <span className="block text-sm text-ink-2">{s.payCodHint}</span>
                </span>
              </label>
            </fieldset>

            <dl className="well space-y-1 px-4 py-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-2">
                  {s.pieces} ({quantity})
                </dt>
                <dd className="num text-ink">{formatKm(product.price * quantity)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-2">{s.delivery}</dt>
                <dd className="num text-ink">{formatKm(SHIPPING_FEE_KM)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-rule pt-1.5 font-semibold">
                <dt className="text-ink">{s.toPay}</dt>
                <dd className="num text-ink">{formatKm(total)}</dd>
              </div>
            </dl>

            {errorText ? (
              <p role="alert" className="notice notice-error">
                {errorText}
              </p>
            ) : null}
            <div className="flex gap-2">
              <button type="button" onClick={() => setStep("pieces")} disabled={pending} className="btn btn-secondary">
                {s.back}
              </button>
              <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary flex-1">
                {pending ? s.ordering : method === "whop" ? s.orderCard : s.orderCod}
              </button>
            </div>
          </form>
        )}
      </div>
      {session ? (
        <WhopCheckoutDialog
          session={session}
          buyerEmail={checkout.buyerEmail}
          strings={checkout.dialog}
          onClose={() => setSession(null)}
        />
      ) : null}
    </li>
  );
}
