import Link from "next/link";

import { requireAdminPage } from "@/lib/admin-guard";
import {
  ORDER_STATUS_LABELS,
  formatKm,
  listAllOrders,
  listAllProducts,
  marginPercent,
  orderCardUrls,
  orderCustomers,
  orderTotal,
  roundMoney,
  unitCost,
  unitMargin,
  withImageUrls,
} from "@/lib/shop";

import { OrderControls, ProductRowActions } from "./shop-row-actions";

function day(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Sarajevo" });
}

/**
 * The shop's stock and orders. Products are what the admin bought to resell
 * (picture, pieces, what they cost, what customers pay); paying customers see
 * the active, in-stock ones in their dashboard and send order requests here.
 */
export default async function AdminShopPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdminPage();
  const { saved } = await searchParams;
  const [products, orders] = await Promise.all([listAllProducts().then(withImageUrls), listAllOrders()]);
  const [cardUrls, customers] = await Promise.all([orderCardUrls(orders), orderCustomers(orders)]);

  const invested = roundMoney(products.reduce((sum, p) => sum + p.total_paid, 0));
  const stockCost = roundMoney(products.reduce((sum, p) => sum + unitCost(p) * p.stock_quantity, 0));
  const stockValue = roundMoney(products.reduce((sum, p) => sum + p.sale_price * p.stock_quantity, 0));
  const openOrders = orders.filter((o) => o.status === "new").length;
  const sold = roundMoney(
    orders.filter((o) => o.status === "confirmed" || o.status === "delivered").reduce((sum, o) => sum + o.unit_price * o.quantity, 0),
  );
  const paidByCard = roundMoney(
    orders.filter((o) => o.payment_method === "whop" && o.payment_status === "paid").reduce((sum, o) => sum + orderTotal(o), 0),
  );

  const openList = orders.filter((o) => o.status === "new" || o.status === "confirmed");
  const doneList = orders.filter((o) => o.status === "delivered" || o.status === "cancelled");
  const renderOrder = (order: (typeof orders)[number]) => (
              <li key={order.id} className="flex flex-col gap-3 border-b border-rule py-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 gap-4">
                {cardUrls.get(order.id) ? (
                  <a href={cardUrls.get(order.id)} target="_blank" rel="noopener noreferrer" className="shrink-0" title="Open the card to print">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cardUrls.get(order.id)} alt="Customer's card" className="aspect-[1240/1754] w-20 rounded-[var(--radius-inner)] border border-rule object-cover" />
                  </a>
                ) : null}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">
                      <span className="num">{order.quantity}</span> × {order.product_name}
                    </p>
                    <span className={`chip ${order.status === "new" ? "chip-warning" : order.status === "cancelled" ? "" : "chip-moss"}`}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-ink-2">
                    <span>
                      <span className="num font-semibold text-ink">{formatKm(orderTotal(order))}</span> ({formatKm(order.unit_price)} each
                      {order.shipping_fee > 0 ? <>, delivery {formatKm(order.shipping_fee)}</> : null})
                    </span>
                    <span
                      className={`chip ${
                        order.payment_method === "cod"
                          ? ""
                          : order.payment_status === "paid"
                            ? "chip-moss"
                            : order.payment_status === "refunded"
                              ? ""
                              : "chip-warning"
                      }`}
                    >
                      {order.payment_method === "cod"
                        ? "Cash on delivery"
                        : order.payment_status === "paid"
                          ? `Paid by card${order.paid_at ? `, ${day(order.paid_at)}` : ""}`
                          : order.payment_status === "refunded"
                            ? "Refunded"
                            : "Card: awaiting payment"}
                    </span>
                  </p>
                  {order.ship_address ? (
                    <p className="mt-1 text-sm text-ink">
                      Ship to: {order.ship_name}, {order.ship_phone}, {order.ship_address}, {order.ship_postal ? `${order.ship_postal} ` : ""}
                      {order.ship_city}
                    </p>
                  ) : null}
                  {(() => {
                    const who = order.user_id ? customers.get(order.user_id) : undefined;
                    const email = who?.email ?? order.customer_email;
                    return (
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-ink">
                        <span className="font-semibold">{who?.name || "No name on the profile"}</span>
                        {who?.phone ? (
                          <a href={`tel:${who.phone.replace(/[^+\d]/g, "")}`} className="num underline">
                            {who.phone}
                          </a>
                        ) : (
                          <span className="text-muted">No phone on the profile</span>
                        )}
                        {email ? (
                          <a href={`mailto:${email}`} className="underline">
                            {email}
                          </a>
                        ) : (
                          <span className="text-muted">Account deleted</span>
                        )}
                        {order.user_id ? (
                          <Link href={`/admin/users/${order.user_id}`} className="underline">
                            Account
                          </Link>
                        ) : null}
                      </p>
                    );
                  })()}
                  {order.note ? <p className="mt-1 max-w-2xl whitespace-pre-line text-ink">&ldquo;{order.note}&rdquo;</p> : null}
                  <p className="meta mt-1">
                    {day(order.created_at)}
                    {order.event_title ? `, event: ${order.event_title}` : ""}
                  </p>
                  {cardUrls.get(order.id) ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={`/api/admin/shop/orders/${order.id}/card-pdf`} className="btn btn-sm btn-primary">
                        Card PDF for printing
                      </a>
                      <a href={cardUrls.get(order.id)} className="btn btn-sm btn-secondary">
                        Card PNG
                      </a>
                    </div>
                  ) : null}
                </div>
                </div>
                <OrderControls order={{ id: order.id, status: order.status, quantity: order.quantity, unit_price: order.unit_price, note: order.note }} />
              </li>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="app-title text-ink">Shop</h1>
          <p className="mt-1 max-w-2xl text-ink-2">
            Products in stock and what customers ordered. Stands and holders sold with the customer&apos;s own QR card in them. Customers with a paid plan see each active, in-stock product on their event&apos;s QR card page, drawn with their card where you placed it, and order there; the order comes with their card as a PNG to print. Nothing is charged online: you get in touch to arrange payment and delivery.
          </p>
        </div>
        <Link href="/admin/shop/new" className="btn btn-primary">
          New product
        </Link>
      </div>

      {saved ? (
        <p role="status" className="notice notice-success">
          Saved.
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          ["Invested", formatKm(invested)],
          ["Stock at cost", formatKm(stockCost)],
          ["Stock at sale price", formatKm(stockValue)],
          ["Sold (confirmed)", formatKm(sold)],
          ["Paid by card", formatKm(paidByCard)],
          ["New orders", String(openOrders)],
        ].map(([label, value]) => (
          <div key={label} className="card px-4 py-3">
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className="num mt-1 text-lg font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className="app-section-title text-ink">Products</h2>
        {products.length === 0 ? (
          <p className="well px-6 py-10 text-ink-2">No products yet. Add the first one when the order arrives.</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-rule text-ink-2">
                <tr>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 text-right font-medium">Stock</th>
                  <th className="px-3 py-3 text-right font-medium">Total paid</th>
                  <th className="px-3 py-3 text-right font-medium">Cost / piece</th>
                  <th className="px-3 py-3 text-right font-medium">Sale price</th>
                  <th className="px-3 py-3 text-right font-medium">Profit / piece</th>
                  <th className="px-4 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const margin = unitMargin(product);
                  const percent = marginPercent(product);
                  return (
                    <tr key={product.id} className="border-b border-rule last:border-b-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={product.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-[var(--radius-inner)] border border-rule object-cover" />
                          ) : (
                            <span className="h-14 w-14 shrink-0 rounded-[var(--radius-inner)] bg-paper-2" aria-hidden="true" />
                          )}
                          <div className="min-w-0">
                            <Link href={`/admin/shop/${product.id}`} className="font-semibold text-ink hover:underline">
                              {product.name}
                            </Link>
                            <p className="meta mt-0.5">
                              {product.is_active ? (product.stock_quantity > 0 ? "Shown to customers" : "Out of stock, hidden") : "Hidden"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="num px-3 py-3 text-right">
                        <span className={product.stock_quantity === 0 ? "text-error" : "text-ink"}>{product.stock_quantity}</span>
                        <span className="text-muted"> / {product.purchased_quantity}</span>
                      </td>
                      <td className="num px-3 py-3 text-right text-ink">{formatKm(product.total_paid)}</td>
                      <td className="num px-3 py-3 text-right text-ink">{formatKm(unitCost(product))}</td>
                      <td className="num px-3 py-3 text-right font-semibold text-ink">{formatKm(product.sale_price)}</td>
                      <td className={`num px-3 py-3 text-right ${margin < 0 ? "text-error" : "text-ink"}`}>
                        {formatKm(margin)}
                        {percent !== null ? <span className="text-muted"> ({percent}%)</span> : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          <Link href={`/admin/shop/${product.id}`} className="btn btn-sm btn-secondary">
                            Edit
                          </Link>
                          <ProductRowActions productId={product.id} active={product.is_active} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="app-section-title text-ink">
          Orders <span className="num text-base font-normal text-muted">{openList.length} open</span>
        </h2>
        {orders.length === 0 ? (
          <p className="well px-6 py-10 text-ink-2">No orders yet.</p>
        ) : (
          <>
            {openList.length === 0 ? (
              <p className="well px-6 py-6 text-ink-2">Nothing open. Finished orders are below.</p>
            ) : (
              <ul className="border-t border-rule">{openList.map(renderOrder)}</ul>
            )}
            {doneList.length > 0 ? (
              <details className="group">
                <summary className="btn btn-sm btn-quiet cursor-pointer list-none">
                  Finished and cancelled ({doneList.length})
                </summary>
                <ul className="mt-2 border-t border-rule opacity-80">{doneList.map(renderOrder)}</ul>
              </details>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
