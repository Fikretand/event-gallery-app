import Link from "next/link";

import { getDictionary, localePrefix, type Locale } from "@/lib/i18n/index";
import { canUseShop, formatKm, listOrdersForUser, listShopProducts, orderTotal, type ShopOrderStatus } from "@/lib/shop";
import type { UserRecord } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/**
 * The dashboard's pointer to the card shop: stands and holders sold with the
 * customer's own QR card in them. Ordering happens on the event's QR card
 * page, where each product is shown with that card; here is only the
 * invitation and the customer's orders. Every signed-in account.
 */
export async function ShopSection({
  audience = "couple",
  profile,
  locale,
  qrHref,
  className,
}: {
  /** A photographer is offered the stand as something to sell on to clients. */
  audience?: "couple" | "photographer";
  profile: Pick<UserRecord, "id" | "role" | "subscription_status"> | null;
  locale: Locale;
  /** The QR card page of the event to order for; null when the owner must pick one. */
  qrHref: string | null;
  className?: string;
}) {
  if (!profile || !canUseShop(profile)) return null;
  const [products, allOrders] = await Promise.all([listShopProducts(), listOrdersForUser(profile.id, 10)]);
  // A card order that was never paid is not an order yet.
  const orders = allOrders.filter((order) => !(order.payment_method === "whop" && order.payment_status === "pending" && order.status === "new"));
  const s = getDictionary(locale).shop;
  const isAdmin = profile.role === "admin";
  const forPhotographer = audience === "photographer";

  if (products.length === 0 && orders.length === 0) {
    // Customers see nothing until something is for sale; the admin sees why.
    if (!isAdmin) return null;
    return (
      <section aria-labelledby="shop-title" className={className}>
        <h2 id="shop-title" className="app-section-title text-ink">
          {s.title}
        </h2>
        <div className="notice mt-[var(--space-md)] flex flex-wrap items-center justify-between gap-3">
          <span>{s.adminEmpty}</span>
          <Link href={`${localePrefix(locale)}/admin/shop/new`} className="btn btn-sm btn-secondary">
            {s.adminAdd}
          </Link>
        </div>
      </section>
    );
  }

  const statusLabel: Record<ShopOrderStatus, string> = {
    new: s.statusNew,
    confirmed: s.statusConfirmed,
    delivered: s.statusDelivered,
    cancelled: s.statusCancelled,
  };

  return (
    <section aria-labelledby="shop-title" className={className}>
      <div className="card grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h2 id="shop-title" className="app-section-title text-ink">
            {forPhotographer ? s.photographerTitle : s.title}
          </h2>
          <p className="mt-1 max-w-2xl text-ink-2">{forPhotographer ? s.photographerBody : s.teaserBody}</p>
          {qrHref ? (
            <Link href={`${qrHref}/stalci`} className="btn btn-primary mt-4">
              {forPhotographer ? s.photographerCta : s.teaserCta}
            </Link>
          ) : (
            <p className="mt-3 font-semibold text-ink">{forPhotographer ? s.photographerPickEvent : s.teaserPickEvent}</p>
          )}
        </div>
        {products.length > 0 ? (
          <ul className="flex gap-2" aria-hidden="true">
            {products.slice(0, 3).map((product) =>
              product.imageUrl ? (
                <li key={product.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={product.imageUrl} alt="" loading="lazy" className="h-20 w-20 rounded-[var(--radius-inner)] border border-rule object-cover" />
                </li>
              ) : null,
            )}
          </ul>
        ) : null}
      </div>

      {orders.length > 0 ? (
        <div className="mt-[var(--space-lg)]">
          <h3 className="font-semibold text-ink">{s.myOrders}</h3>
          <ul className="mt-2 border-t border-rule">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-rule py-3 text-sm">
                <span className="text-ink">
                  <span className="num">{order.quantity}</span> × {order.product_name}
                  {order.event_title ? <span className="text-ink-2">, {order.event_title}</span> : null}
                  <span className="num text-ink-2"> ({formatKm(orderTotal(order))})</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="meta">{formatDate(order.created_at, locale)}</span>
                  <span className={`chip ${order.status === "cancelled" ? "" : order.status === "new" ? "chip-warning" : "chip-moss"}`}>
                    {statusLabel[order.status]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
