/**
 * Shop: decoration products the admin buys in bulk and resells to paying
 * customers (table numbers, card holders, sign stands…). This file is the part
 * both the server and client components need: row types and pure helpers. No
 * database or storage code here.
 */

export type ShopProduct = {
  id: string;
  name: string;
  description: string | null;
  image_key: string | null;
  purchased_quantity: number;
  total_paid: number;
  stock_quantity: number;
  sale_price: number;
  is_active: boolean;
  sort_order: number;
  /** Where the customer's card is drawn on the photo, in % of its width/height (left, top) and width. */
  card_x: number;
  card_y: number;
  card_w: number;
  /** The card's height on the photo in % of the photo; null = A-format from card_w. */
  card_h: number | null;
  /** How big the card is printed for this product, e.g. "10 × 15 cm". */
  print_size: string | null;
  /** More photos of the product: the first shows before the card photo, the rest after it. */
  extra_image_keys: string[];
  /** Transparent layer drawn over the customer's card (a ring or clip in front of it). */
  front_image_key: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * The order the customer sees a product's photos in: the first extra photo,
 * then the main photo (the one their card is drawn on), then the rest. The
 * index of the main photo comes back with the list.
 */
export function gallerySlides<T>(main: T | null, extras: T[]): { slides: T[]; cardSlide: number } {
  if (!main) return { slides: extras, cardSlide: -1 };
  if (extras.length === 0) return { slides: [main], cardSlide: 0 };
  return { slides: [extras[0], main, ...extras.slice(1)], cardSlide: 1 };
}

/**
 * The product's 3D model goes second in the gallery (owner, 2026-12-06):
 * right after the first photo, before the photo with the customer's card.
 */
export function withModelSlide<T>(gallery: { slides: T[]; cardSlide: number }, model: T | null): { slides: T[]; cardSlide: number } {
  if (model === null) return gallery;
  const at = Math.min(1, gallery.slides.length);
  return {
    slides: [...gallery.slides.slice(0, at), model, ...gallery.slides.slice(at)],
    cardSlide: gallery.cardSlide >= at ? gallery.cardSlide + 1 : gallery.cardSlide,
  };
}

/** The QR card's proportions (A4 portrait, the editor's 1240 × 1754 canvas). */
export const CARD_ASPECT = 1754 / 1240;

export const PAYMENT_METHODS = ["cod", "whop"] as const;
/** cod = pouzeće (paid to the courier), whop = card, paid at once. */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded";

/** Delivery, KM, the same for both ways of paying (owner, 2026-12-02). */
export const SHIPPING_FEE_KM = 12;

/** What the customer pays for an order: pieces plus delivery. */
export function orderTotal(order: { unit_price: number; quantity: number; shipping_fee?: number | null }) {
  return roundMoney(Number(order.unit_price) * order.quantity + Number(order.shipping_fee ?? 0));
}

export type Delivery = { name: string; phone: string; address: string; city: string; postal: string };

/**
 * Clean the delivery fields a customer typed. Returns the field that is
 * missing or wrong, or the cleaned values. Name, phone, address and city are
 * needed to send a parcel; the postal code is optional (the courier finds it).
 */
export function readDelivery(raw: Partial<Record<keyof Delivery, unknown>>): { value?: Delivery; missing?: keyof Delivery } {
  const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const value: Delivery = {
    name: text(raw.name, 120),
    phone: text(raw.phone, 40),
    address: text(raw.address, 200),
    city: text(raw.city, 80),
    postal: text(raw.postal, 12),
  };
  if (value.name.length < 2) return { missing: "name" };
  if (value.phone.replace(/[^\d]/g, "").length < 6) return { missing: "phone" };
  if (value.address.length < 3) return { missing: "address" };
  if (value.city.length < 2) return { missing: "city" };
  return { value };
}

export const ORDER_STATUSES = ["new", "confirmed", "delivered", "cancelled"] as const;
export type ShopOrderStatus = (typeof ORDER_STATUSES)[number];

export type ShopOrder = {
  id: string;
  product_id: string | null;
  product_name: string;
  unit_price: number;
  quantity: number;
  user_id: string | null;
  customer_email: string | null;
  note: string | null;
  status: ShopOrderStatus;
  stock_reserved: boolean;
  event_id: string | null;
  event_title: string | null;
  /** The customer's card as ordered, for printing (R2, shop-orders/<order id>/…). */
  card_image_key: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  shipping_fee: number;
  paid_at: string | null;
  whop_checkout_id: string | null;
  whop_payment_id: string | null;
  ship_name: string | null;
  ship_phone: string | null;
  ship_address: string | null;
  ship_city: string | null;
  ship_postal: string | null;
  created_at: string;
  updated_at: string;
};

export const ORDER_STATUS_LABELS: Record<ShopOrderStatus, string> = {
  new: "New",
  confirmed: "Confirmed",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** Most pieces one order can ask for. */
export const MAX_ORDER_QUANTITY = 1000;

const SHOP_IMAGE_RE = /^shop\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/;

/** A stored key is signed only when it really is this product's picture. */
export function isShopImageKey(key: string | null | undefined, productId: string): key is string {
  return typeof key === "string" && SHOP_IMAGE_RE.test(key) && key.startsWith(`shop/${productId}/`);
}

const ORDER_CARD_RE = /^shop-orders\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/;

/** An order's card image key, only inside that order's own folder. */
export function isOrderCardKey(key: string | null | undefined, orderId: string): key is string {
  return typeof key === "string" && ORDER_CARD_RE.test(key) && key.startsWith(`shop-orders/${orderId}/`);
}

/**
 * The card's box on the product photo, clamped so it never leaves the photo:
 * left/top/width in % of the photo, height in % of the photo's width (the
 * card keeps its A4 proportions; the page turns it into a CSS box).
 */
export function cardPlacement(product: Pick<ShopProduct, "card_x" | "card_y" | "card_w"> & { card_h?: number | null }) {
  const w = Math.min(Math.max(Number(product.card_w) || 50, 1), 100);
  const x = Math.min(Math.max(Number(product.card_x) || 0, 0), 100 - w);
  const y = Math.min(Math.max(Number(product.card_y) || 0, 0), 100);
  const rawH = product.card_h === null || product.card_h === undefined ? NaN : Number(product.card_h);
  const h = Number.isFinite(rawH) && rawH > 0 ? Math.min(Math.max(rawH, 1), 100 - y) : w * CARD_ASPECT;
  return { left: x, top: y, width: w, height: Math.round(h * 100) / 100 };
}

/**
 * The colour along a card's outer edge, as "#rrggbb": the average of a thin
 * band around all four sides. When the card is shorter or narrower than the
 * spot it fills (a 10 × 15 frame holds an A-format card), the gap is filled
 * with this colour, on screen and in the print file, so the card reads as one
 * printed sheet instead of a card with paper strips around it.
 */
export function edgeColor(rgba: Uint8ClampedArray | Uint8Array | Buffer, width: number, height: number, band = 4): string {
  let r = 0, g = 0, b = 0, n = 0;
  const take = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    if (rgba[o + 3] === 0) return;
    r += rgba[o]; g += rgba[o + 1]; b += rgba[o + 2]; n++;
  };
  const stepX = Math.max(1, Math.floor(width / 64));
  const stepY = Math.max(1, Math.floor(height / 64));
  for (let d = 0; d < band; d++) {
    for (let x = 0; x < width; x += stepX) { take(x, d); take(x, height - 1 - d); }
    for (let y = 0; y < height; y += stepY) { take(d, y); take(width - 1 - d, y); }
  }
  if (n === 0) return "#f7f2ea";
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Round to whole fenings (2 decimals) without floating-point drift. */
export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * "12,50", "12.50", "1.234,50" or "12" → 12.5. Returns null for anything that
 * is not a non-negative amount, so a typo never saves as 0.
 */
export function parseMoney(raw: string): number | null {
  let text = raw.trim().replace(/\s|KM|BAM/gi, "");
  if (!text) return null;
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma > lastDot) {
    // Comma is the decimal mark: drop thousands dots.
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (lastComma !== -1) {
    // Dot is the decimal mark: drop thousands commas.
    text = text.replace(/,/g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? roundMoney(value) : null;
}

/** A whole number of pieces, ≥ 0, or null. */
export function parseQuantity(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d{1,7}$/.test(text)) return null;
  return Number(text);
}

/** What one piece cost the shop: total paid / pieces bought (0 when none were bought). */
export function unitCost(product: Pick<ShopProduct, "total_paid" | "purchased_quantity">) {
  if (product.purchased_quantity <= 0) return 0;
  return roundMoney(Number(product.total_paid) / product.purchased_quantity);
}

/** Profit on one piece sold at the sale price. */
export function unitMargin(product: Pick<ShopProduct, "total_paid" | "purchased_quantity" | "sale_price">) {
  return roundMoney(Number(product.sale_price) - unitCost(product));
}

/** Margin as a share of the sale price, 0–100, or null when there is no price. */
export function marginPercent(product: Pick<ShopProduct, "total_paid" | "purchased_quantity" | "sale_price">) {
  const price = Number(product.sale_price);
  if (price <= 0) return null;
  return Math.round((unitMargin(product) / price) * 100);
}

/** "12,50 KM" — the way prices read in Bosnia. */
export function formatKm(value: number) {
  // Written by hand: browsers without Bosnian locale data fell back to "12.00".
  const [whole, cents] = roundMoney(Number(value)).toFixed(2).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cents} KM`;
}

/**
 * How stock moves when an order changes status. An order takes its pieces out
 * of stock when it is confirmed or delivered, and gives them back when it is
 * cancelled (or set back to new). Returns the change to stock_quantity and
 * whether the order holds stock afterwards.
 */
export function stockChangeForStatus(
  order: Pick<ShopOrder, "quantity" | "stock_reserved">,
  next: ShopOrderStatus,
): { delta: number; reserved: boolean } {
  const shouldHold = next === "confirmed" || next === "delivered";
  if (shouldHold === order.stock_reserved) return { delta: 0, reserved: order.stock_reserved };
  return shouldHold ? { delta: -order.quantity, reserved: true } : { delta: order.quantity, reserved: false };
}
