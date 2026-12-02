import QRCode from "qrcode";

import { QrCardOverview, type CardShop } from "@/components/qr-card-overview";
import { getUserProfile } from "@/lib/auth";
import { getOwnerEventContext } from "@/lib/event-context";
import { eventLinks, generateUploadQrDataUrl } from "@/lib/events";
import { getDictionary, localePrefix, type Locale } from "@/lib/i18n/index";
import { formatDate } from "@/lib/utils";
import { BRAND_HEX } from "@/lib/brand-colors";
import { canUseShop, cardPlacement, formatKm, listOrdersForUser, listShopProducts, type ShopOrderStatus } from "@/lib/shop";

/** The stands and holders this owner can order with their card in them: only on a paid plan. */
async function loadCardShop(locale: Locale, userId: string, eventId: string, profile: Awaited<ReturnType<typeof getUserProfile>>): Promise<CardShop | null> {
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

/**
 * The event's QR card: see it first, then download it or open the editor.
 * The menu used to drop the owner straight into the full-screen editor.
 */
export async function EventQr({ locale, slug }: { locale: Locale; slug: string }) {
  const dict = getDictionary(locale);
  const d = dict.dashboard;
  const prefix = localePrefix(locale);

  const { event, user, supabase } = await getOwnerEventContext(slug);
  const links = eventLinks(event.slug);

  const [plainQr, cardQr, shop] = await Promise.all([
    generateUploadQrDataUrl(event.slug),
    // The same code the editor places on the card: large, on the card's paper tone.
    QRCode.toDataURL(links.uploadUrl, { width: 1200, margin: 1, color: { dark: BRAND_HEX.ink, light: BRAND_HEX.paper } }),
    getUserProfile(supabase, user.id).then((profile) => loadCardShop(locale, user.id, event.id, profile)),
  ]);

  return (
    <QrCardOverview
      slug={event.slug}
      card={{
        title: event.title || "Confetti",
        date: event.event_date ? formatDate(event.event_date.slice(0, 10), locale) : null,
        qrDataUrl: cardQr,
      }}
      plainQrDataUrl={plainQr}
      uploadUrl={links.uploadUrl}
      editorHref={`${prefix}/dashboard/events/${event.slug}/qr-card-editor`}
      strings={d.qrCard.page}
      qrHint={d.event.qrSharingHint}
      shop={shop}
    />
  );
}
