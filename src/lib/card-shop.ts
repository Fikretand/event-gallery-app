import { getDictionary, type Locale } from "@/lib/i18n/index";
import type { CardShop } from "@/components/card-stands";
import { canUseShop, cardPlacement, formatKm, listOrdersForUser, listShopProducts, type ShopOrderStatus } from "@/lib/shop";
import type { UserRecord } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/** The stands and holders this owner can order with their card in them: only on a paid plan. */
export async function loadCardShop(
  locale: Locale,
  userId: string,
  eventId: string,
  profile: Pick<UserRecord, "role" | "subscription_status"> | null,
): Promise<CardShop | null> {
  if (!canUseShop(profile)) return null;
  const s = getDictionary(locale).shop;
  const [products, orders] = await Promise.all([listShopProducts(), listOrdersForUser(userId, 10, eventId)]);
  const status: Record<ShopOrderStatus, string> = {
    new: s.statusNew,
    confirmed: s.statusConfirmed,
    delivered: s.statusDelivered,
    cancelled: s.statusCancelled,
  };
  return {
    title: s.title,
    body: s.body,
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      frontUrl: product.frontUrl,
      extraUrls: product.extraUrls.map((extra) => extra.url),
      price: product.sale_price,
      stock: product.stock_quantity,
      printSize: product.print_size,
      place: cardPlacement(product),
    })),
    strings: {
      perPiece: s.perPiece,
      inStock: s.inStock,
      printSize: s.printSize,
      withYourCard: s.withYourCard,
      photoOf: s.photoOf,
      previousPhoto: s.previousPhoto,
      nextPhoto: s.nextPhoto,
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
      errorCard: s.errorCard,
      errorFailed: s.errorFailed,
    },
    myOrders: {
      title: s.myOrders,
      items: orders.map((order) => ({
        id: order.id,
        label: `${order.quantity} × ${order.product_name} (${formatKm(order.unit_price * order.quantity)}), ${formatDate(order.created_at, locale)}`,
        status: status[order.status],
        tone: order.status === "new" ? "new" : order.status === "cancelled" ? "off" : "done",
      })),
    },
  };
}

