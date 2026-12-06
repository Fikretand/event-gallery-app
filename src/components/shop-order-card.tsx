"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { StandModelViewer } from "@/components/stand-model-viewer";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "@/components/ui/icons";
import { WhopCheckoutDialog, type CheckoutDialogStrings } from "@/components/whop-checkout-dialog";
import { t } from "@/lib/i18n/index";
import { placeShopOrderAction, type PlaceOrderState } from "@/lib/shop-actions";
import type { StandModel } from "@/lib/shop-models";
import { SHIPPING_FEE_KM, formatKm, gallerySlides, orderTotal, withModelSlide, type Delivery, type PaymentMethod } from "@/lib/shop-shared";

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
  /** The stand in 3D, second in the gallery; null when there is no model. */
  model: StandModel | null;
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
  viewProduct: string;
  closeProduct: string;
  model3d: string;
  model3dHint: string;
  model3dThumb: string;
};

/** What the customer is asked for at checkout, filled from their profile. */
export type ShopCheckoutSetup = {
  delivery: Delivery;
  /** Card payment through Whop is set up on this server. */
  cardPayment: boolean;
  buyerEmail?: string;
  dialog: CheckoutDialogStrings;
};

type CardLook = { cardPreview: string | null; cardEdge?: string | null };

/**
 * One photo of the product. On the main photo the customer's own card is
 * drawn into the photographed card: in its proportions, the rest of the spot
 * in the card's edge colour, the photo's light multiplied over it, and the
 * holder's front layer (ring, clip, wooden base) on top.
 */
function ProductPhoto({
  product,
  src,
  withCard,
  look,
  label,
  eager = false,
}: {
  product: ShopCardProduct;
  src: string | null;
  withCard: boolean;
  look: CardLook;
  label?: string;
  eager?: boolean;
}) {
  const { cardPreview, cardEdge } = look;
  const box = {
    left: `${product.place.left}%`,
    top: `${product.place.top}%`,
    width: `${product.place.width}%`,
    height: `${product.place.height}%`,
  };
  return (
    <>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading={eager ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {withCard && cardPreview ? (
        <span className="absolute flex items-center justify-center overflow-hidden" style={{ ...box, backgroundColor: cardEdge ?? "var(--color-paper)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cardPreview} alt="" className="h-full w-full object-contain" />
        </span>
      ) : null}
      {withCard && cardPreview && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80 mix-blend-multiply"
          style={{
            clipPath: `inset(${product.place.top}% ${100 - product.place.left - product.place.width}% ${100 - product.place.top - product.place.height}% ${product.place.left}%)`,
          }}
        />
      ) : null}
      {withCard && product.frontUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.frontUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {withCard && label ? <span className="chip absolute bottom-3 left-3 bg-card">{label}</span> : null}
    </>
  );
}

/**
 * One stand in the list: its photo with the customer's card in it, the name
 * and price, and two buttons. Both open the product; "Naruči" opens it with
 * the order form already unfolded.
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
  const [open, setOpen] = useState<null | "view" | "order">(null);
  const look = { cardPreview, cardEdge };
  const listPhoto = product.imageUrl ?? product.extraUrls[0] ?? null;

  return (
    <li className="card flex min-w-0 flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen("view")}
        aria-label={`${s.viewProduct}: ${product.name}`}
        className="relative block aspect-square w-full overflow-hidden bg-paper-2"
      >
        <ProductPhoto product={product} src={listPhoto} withCard={Boolean(product.imageUrl)} look={look} label={s.withYourCard} />
      </button>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-semibold text-ink">{product.name}</h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="num text-lg font-semibold text-ink">{formatKm(product.price)}</span>
            <span className="text-sm text-ink-2">{s.perPiece}</span>
            <span className="meta ml-auto">{t(s.inStock, { count: product.stock })}</span>
          </p>
        </div>
        <div className="mt-auto grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setOpen("view")} className="btn btn-secondary">
            {s.viewProduct}
          </button>
          <button type="button" onClick={() => setOpen("order")} className="btn btn-primary">
            {s.order}
          </button>
        </div>
      </div>
      {open ? (
        <ProductDialog
          product={product}
          slug={slug}
          look={look}
          getCard={getCard}
          checkout={checkout}
          strings={s}
          startOrdering={open === "order"}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </li>
  );
}

/**
 * The product, large: every photo, the description, the print size and the
 * stock, and the order form, which unfolds under "Naruči": pieces, delivery,
 * payment, and a note last. Full screen on a phone.
 */
function ProductDialog({
  product,
  slug,
  look,
  getCard,
  checkout,
  strings: s,
  startOrdering,
  onClose,
}: {
  product: ShopCardProduct;
  slug: string;
  look: CardLook;
  getCard: () => Promise<Blob>;
  checkout: ShopCheckoutSetup;
  strings: ShopCardStrings;
  startOrdering: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const orderRef = useRef<HTMLDivElement>(null);
  const { slides, cardSlide } = withModelSlide(gallerySlides(product.imageUrl, product.extraUrls), product.model?.src ?? null);
  const isModel = (src: string | undefined) => Boolean(product.model && src === product.model.src);
  const [slide, setSlide] = useState(cardSlide >= 0 ? cardSlide : 0);
  const go = (step: number) => setSlide((index) => (index + step + slides.length) % Math.max(slides.length, 1));

  const [ordering, setOrdering] = useState(startOrdering);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [delivery, setDelivery] = useState<Delivery>(checkout.delivery);
  const [method, setMethod] = useState<PaymentMethod>(checkout.cardPayment ? "whop" : "cod");
  const [state, setState] = useState<PlaceOrderState>(undefined);
  const [session, setSession] = useState<NonNullable<PlaceOrderState>["checkout"] | null>(null);
  const [pending, startTransition] = useTransition();
  const total = orderTotal({ unit_price: product.price, quantity, shipping_fee: SHIPPING_FEE_KM });
  const fieldLabel: Record<keyof Delivery, string> = {
    name: s.shipName,
    phone: s.shipPhone,
    address: s.shipAddress,
    city: s.shipCity,
    postal: s.shipPostal,
  };

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (ordering) orderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [ordering]);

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

  const done = Boolean(state?.ok);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dimmed area around the panel (the dialog element
        // itself, not anything inside it) closes the product.
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label={product.name}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-card p-0 text-ink backdrop:bg-ink/50 md:m-auto md:h-auto md:max-h-[92dvh] md:w-[min(64rem,94vw)] md:rounded-[var(--radius-card)] md:border md:border-rule md:shadow-[var(--shadow-overlay)]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-rule bg-card px-4 py-3 md:px-6">
        <h2 className="title truncate text-ink">{product.name}</h2>
        <button type="button" onClick={onClose} aria-label={s.closeProduct} className="btn btn-sm btn-quiet">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="grid gap-6 p-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:p-6">
        <div>
          <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-image)] bg-paper-2">
            {product.model && isModel(slides[slide]) ? (
              <StandModelViewer model={product.model} label={s.model3d} hint={s.model3dHint} />
            ) : (
              <ProductPhoto product={product} src={slides[slide] ?? null} withCard={slide === cardSlide} look={look} label={s.withYourCard} eager />
            )}
            {slides.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label={s.previousPhoto}
                  className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink shadow-sm hover:bg-card"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label={s.nextPhoto}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-ink shadow-sm hover:bg-card"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </>
            ) : null}
          </div>
          {slides.length > 1 ? (
            <div className="mt-3 flex gap-2">
              {slides.map((src, index) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSlide(index)}
                  aria-label={t(s.photoOf, { n: index + 1, total: slides.length })}
                  aria-current={index === slide ? "true" : undefined}
                  className={`relative aspect-square w-16 overflow-hidden rounded-[var(--radius-inner)] border-2 sm:w-20 ${index === slide ? "border-accent" : "border-transparent"}`}
                >
                  {product.model && isModel(src) ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={product.model.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      <span className="chip absolute bottom-1 right-1 bg-card px-1.5 py-0 text-xs">{s.model3dThumb}</span>
                    </>
                  ) : (
                    <ProductPhoto product={product} src={src} withCard={index === cardSlide} look={look} />
                  )}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="num text-2xl font-semibold text-ink">{formatKm(product.price)}</span>
            <span className="text-ink-2">{s.perPiece}</span>
          </p>
          <p className="meta mt-1">{t(s.inStock, { count: product.stock })}</p>
          {product.description ? <p className="mt-4 text-ink-2">{product.description}</p> : null}
          {product.printSize ? <p className="mt-2 text-sm text-ink-2">{t(s.printSize, { size: product.printSize })}</p> : null}

          <div ref={orderRef} className="scroll-mt-20">
            {done && !state?.checkout ? (
              <p role="status" className="notice notice-success mt-6">
                {s.orderedCod}
              </p>
            ) : done && state?.checkout && !session ? (
              <p role="status" className="notice mt-6">
                {s.paidThanks}
              </p>
            ) : !ordering ? (
              <button type="button" onClick={() => setOrdering(true)} className="btn btn-primary mt-6 w-full">
                {s.order}
              </button>
            ) : (
              <form onSubmit={submit} className="mt-6 space-y-5 border-t border-rule pt-5">
                <label className="flex w-28 flex-col gap-1.5">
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
                <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary w-full">
                  {pending ? s.ordering : method === "whop" ? s.orderCard : s.orderCod}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {session ? (
        <WhopCheckoutDialog session={session} buyerEmail={checkout.buyerEmail} strings={checkout.dialog} onClose={() => setSession(null)} />
      ) : null}
    </dialog>
  );
}
