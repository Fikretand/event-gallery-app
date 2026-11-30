import Link from "next/link";

import { ShopOrderCard } from "@/components/shop-order-card";
import { getDictionary, localePrefix, type Locale } from "@/lib/i18n/index";
import { canUseShop, formatKm, listOrdersForUser, listShopProducts, type ShopOrderStatus } from "@/lib/shop";
import type { UserRecord } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/**
 * "Dekoracije za vaš događaj": the shop's in-stock products, shown in the
 * dashboard of accounts that paid for a plan (set up in /admin/shop). Renders
 * nothing for everyone else, or when nothing is for sale.
 */
export async function ShopSection({
  profile,
  locale,
  className,
}: {
  profile: Pick<UserRecord, "id" | "role" | "subscription_status"> | null;
  locale: Locale;
  className?: string;
}) {
  if (!profile || !canUseShop(profile)) return null;
  const [products, orders] = await Promise.all([listShopProducts(), listOrdersForUser(profile.id, 10)]);
  const s = getDictionary(locale).shop;
  const isAdmin = profile.role === "admin";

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
      <h2 id="shop-title" className="app-section-title text-ink">
        {s.title}
      </h2>
      <p className="mt-1 max-w-2xl text-ink-2">{s.body}</p>

      {products.length > 0 ? (
        <ul className="mt-[var(--space-lg)] grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((product) => (
            <ShopOrderCard
              key={product.id}
              product={{
                id: product.id,
                name: product.name,
                description: product.description,
                imageUrl: product.imageUrl,
                price: product.sale_price,
                stock: product.stock_quantity,
              }}
              strings={{
                perPiece: s.perPiece,
                inStock: s.inStock,
                quantity: s.quantity,
                note: s.note,
                notePlaceholder: s.notePlaceholder,
                order: s.order,
                ordering: s.ordering,
                total: s.total,
                ordered: s.ordered,
                errorQuantity: s.errorQuantity,
                errorStock: s.errorStock,
                errorUnavailable: s.errorUnavailable,
                errorFailed: s.errorFailed,
              }}
            />
          ))}
        </ul>
      ) : null}

      {orders.length > 0 ? (
        <div className="mt-[var(--space-lg)]">
          <h3 className="font-semibold text-ink">{s.myOrders}</h3>
          <ul className="mt-2 border-t border-rule">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-rule py-3 text-sm">
                <span className="text-ink">
                  <span className="num">{order.quantity}</span> × {order.product_name}
                  <span className="num text-ink-2"> ({formatKm(order.unit_price * order.quantity)})</span>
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
