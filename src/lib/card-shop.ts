import type { CardShop } from "@/components/card-stands";
import { hasWhop } from "@/lib/env";
import { getDictionary, type Locale } from "@/lib/i18n/index";
import {
  canUseShop,
  cardPlacement,
  formatKm,
  listOrdersForUser,
  listShopProducts,
  orderTotal,
  type ShopOrder,
  type ShopOrderStatus,
} from "@/lib/shop";
import { standModelFor } from "@/lib/shop-models";
import type { UserRecord } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/**
 * The stands and holders this owner can order with their card in them (only
 * on a paid plan), the checkout setup (delivery filled from the profile, card
 * payment when Whop is configured) and this event's orders.
 */
export async function loadCardShop(
  locale: Locale,
  userId: string,
  eventId: string,
  profile: Pick<UserRecord, "role" | "subscription_status" | "full_name" | "phone" | "city" | "email"> | null,
): Promise<CardShop | null> {
  if (!canUseShop(profile)) return null;
  const dict = getDictionary(locale);
  const s = dict.shop;
  const [products, orders] = await Promise.all([listShopProducts(), listOrdersForUser(userId, 10, eventId)]);
  const status: Record<ShopOrderStatus, string> = {
    new: s.statusNew,
    confirmed: s.statusConfirmed,
    delivered: s.statusDelivered,
    cancelled: s.statusCancelled,
  };
  const payment = (order: ShopOrder) =>
    order.payment_method === "cod"
      ? s.payStatusCod
      : order.payment_status === "paid"
        ? s.payStatusPaid
        : order.payment_status === "refunded"
          ? s.payStatusRefunded
          : s.payStatusPending;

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
      model: standModelFor(product.id),
    })),
    checkout: {
      delivery: {
        name: profile?.full_name ?? "",
        phone: profile?.phone ?? "",
        address: "",
        city: profile?.city ?? "",
        postal: "",
      },
      cardPayment: hasWhop,
      buyerEmail: profile?.email ?? undefined,
      dialog: { title: dict.dashboard.billing.checkoutTitle, close: dict.dashboard.billing.checkoutClose },
    },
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
      continue: s.continue,
      back: s.back,
      deliveryTitle: s.deliveryTitle,
      shipName: s.shipName,
      shipPhone: s.shipPhone,
      shipAddress: s.shipAddress,
      shipCity: s.shipCity,
      shipPostal: s.shipPostal,
      payTitle: s.payTitle,
      payCod: s.payCod,
      payCodHint: s.payCodHint,
      payCard: s.payCard,
      payCardHint: s.payCardHint,
      pieces: s.pieces,
      delivery: s.delivery,
      toPay: s.toPay,
      orderCod: s.orderCod,
      orderCard: s.orderCard,
      errorDelivery: s.errorDelivery,
      errorPayment: s.errorPayment,
      orderedCod: s.orderedCod,
      paidThanks: s.paidThanks,
      viewProduct: s.viewProduct,
      model3d: s.model3d,
      model3dHint: s.model3dHint,
      model3dThumb: s.model3dThumb,
      closeProduct: s.closeProduct,
    },
    paidThanks: s.paidThanks,
    ownCard: s.ownCard,
    myOrders: {
      title: s.myOrders,
      items: orders
        // A card order that was never paid is not an order yet.
        .filter((order) => !(order.payment_method === "whop" && order.payment_status === "pending" && order.status === "new"))
        .map((order) => ({
          id: order.id,
          label: `${order.quantity} × ${order.product_name} (${formatKm(orderTotal(order))}), ${formatDate(order.created_at, locale)}`,
          status: `${status[order.status]}, ${payment(order)}`,
          tone: order.status === "new" ? "new" : order.status === "cancelled" ? "off" : "done",
        })),
    },
  };
}
