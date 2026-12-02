import { hasActiveSubscription } from "@/lib/billing";
import { isOrderCardKey, isShopImageKey, type ShopOrder, type ShopProduct } from "@/lib/shop-shared";
import { createSignedDownloadUrl } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { UserRecord } from "@/lib/types";

export * from "@/lib/shop-shared";

/**
 * Shop reads. Tables shop_products and shop_orders are service role only
 * (migration round8_video_message_privacy_and_shop.sql); customers reach them
 * through these functions and the actions in shop-actions.ts.
 */

function admin() {
  return createSupabaseAdminClient();
}

/** Money columns come back as numbers or numeric strings; keep them numbers. */
function normalizeProduct(row: ShopProduct): ShopProduct {
  return {
    ...row,
    total_paid: Number(row.total_paid),
    sale_price: Number(row.sale_price),
    card_x: Number(row.card_x ?? 25),
    card_y: Number(row.card_y ?? 12),
    card_w: Number(row.card_w ?? 50),
    card_h: row.card_h === null || row.card_h === undefined ? null : Number(row.card_h),
    extra_image_keys: Array.isArray(row.extra_image_keys) ? row.extra_image_keys : [],
    front_image_key: row.front_image_key ?? null,
  };
}

function normalizeOrder(row: ShopOrder): ShopOrder {
  return {
    ...row,
    unit_price: Number(row.unit_price),
    shipping_fee: Number(row.shipping_fee ?? 0),
    payment_method: row.payment_method ?? "cod",
    payment_status: row.payment_status ?? "unpaid",
  };
}

/** Who sees the shop in their dashboard: accounts that paid for a plan, and admins. */
export function canUseShop(profile: Pick<UserRecord, "role" | "subscription_status"> | null | undefined) {
  if (!profile) return false;
  return profile.role === "admin" || hasActiveSubscription(profile);
}

export async function listAllProducts(): Promise<ShopProduct[]> {
  const client = admin();
  if (!client) return [];
  const { data, error } = await client
    .from("shop_products")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[shop] list products failed", error.message);
    return [];
  }
  return ((data ?? []) as ShopProduct[]).map(normalizeProduct);
}

export async function getProduct(id: string): Promise<ShopProduct | null> {
  const client = admin();
  if (!client) return null;
  const { data } = await client.from("shop_products").select("*").eq("id", id).maybeSingle();
  return data ? normalizeProduct(data as ShopProduct) : null;
}

export type ProductView = ShopProduct & {
  imageUrl: string | null;
  frontUrl: string | null;
  extraUrls: { key: string; url: string }[];
};

/** A signed link for one of this product's own pictures, or null. */
async function signProductKey(key: string | null | undefined, productId: string) {
  return isShopImageKey(key, productId) ? await createSignedDownloadUrl(key).catch(() => null) : null;
}

export async function withImageUrls(products: ShopProduct[]): Promise<ProductView[]> {
  return Promise.all(
    products.map(async (product) => {
      const [imageUrl, frontUrl, extras] = await Promise.all([
        signProductKey(product.image_key, product.id),
        signProductKey(product.front_image_key, product.id),
        Promise.all(product.extra_image_keys.map(async (key) => ({ key, url: await signProductKey(key, product.id) }))),
      ]);
      return {
        ...product,
        imageUrl,
        frontUrl,
        extraUrls: extras.filter((extra): extra is { key: string; url: string } => Boolean(extra.url)),
      };
    }),
  );
}

/**
 * What customers can order right now: active products, in stock. A failure
 * here never breaks the dashboard it decorates: it shows no shop instead.
 */
export async function listShopProducts(): Promise<ProductView[]> {
  const client = admin();
  if (!client) return [];
  const { data, error } = await client
    .from("shop_products")
    .select("*")
    .eq("is_active", true)
    .gt("stock_quantity", 0)
    .gt("sale_price", 0)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    console.error("[shop] live products failed", error.message);
    return [];
  }
  return withImageUrls(((data ?? []) as ShopProduct[]).map(normalizeProduct));
}

export async function listAllOrders(limit = 200): Promise<ShopOrder[]> {
  const client = admin();
  if (!client) return [];
  const { data, error } = await client
    .from("shop_orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("[shop] list orders failed", error.message);
    return [];
  }
  return ((data ?? []) as ShopOrder[]).map(normalizeOrder);
}

export async function listOrdersForUser(userId: string, limit = 20, eventId?: string): Promise<ShopOrder[]> {
  const client = admin();
  if (!client) return [];
  let query = client.from("shop_orders").select("*").eq("user_id", userId);
  if (eventId) query = query.eq("event_id", eventId);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("[shop] user orders failed", error.message);
    return [];
  }
  return ((data ?? []) as ShopOrder[]).map(normalizeOrder);
}

/** Signed links to the cards customers ordered, by order id (admin only). */
export async function orderCardUrls(orders: ShopOrder[]): Promise<Map<string, string>> {
  const entries = await Promise.all(
    orders.map(async (order) => {
      if (!isOrderCardKey(order.card_image_key, order.id)) return null;
      const url = await createSignedDownloadUrl(order.card_image_key, `kartica-${order.id.slice(0, 8)}.png`).catch(() => null);
      return url ? ([order.id, url] as const) : null;
    }),
  );
  return new Map(entries.filter((entry): entry is readonly [string, string] => entry !== null));
}

export type OrderCustomer = { name: string | null; phone: string | null; email: string | null };

/** Name, phone and email from each ordering account's profile (admin only). */
export async function orderCustomers(orders: ShopOrder[]): Promise<Map<string, OrderCustomer>> {
  const client = admin();
  const ids = [...new Set(orders.map((order) => order.user_id).filter((id): id is string => Boolean(id)))];
  if (!client || ids.length === 0) return new Map();
  const { data, error } = await client.from("users").select("id, full_name, phone, email").in("id", ids);
  if (error) {
    console.error("[shop] order customers failed", error.message);
    return new Map();
  }
  return new Map(
    (data ?? []).map((row: { id: string; full_name: string | null; phone: string | null; email: string | null }) => [
      row.id,
      { name: row.full_name, phone: row.phone, email: row.email },
    ]),
  );
}
