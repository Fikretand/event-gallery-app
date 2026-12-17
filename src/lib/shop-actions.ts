"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";

import { getRequiredUser } from "@/lib/auth";
import { createWhopShopCheckout } from "@/lib/billing";
import { env, hasWhop } from "@/lib/env";
import { absoluteUrl } from "@/lib/utils";
import {
  MAX_ORDER_QUANTITY,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  SHIPPING_FEE_KM,
  canUseShop,
  cardPlacement,
  orderTotal,
  readDelivery,
  isOrderCardKey,
  getProduct,
  isShopImageKey,
  parseMoney,
  parseQuantity,
  stockChangeForStatus,
  type ShopOrder,
  type ShopOrderStatus,
} from "@/lib/shop";
import { deleteStoredObject, putStoredObject } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { UserRecord } from "@/lib/types";

async function requireAdmin() {
  const { user } = await getRequiredUser();
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Admin client unavailable.");
  const { data } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  if (data?.role !== "admin") redirect("/dashboard");
  return { admin };
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // under the 6 MB server-action body limit

type ProductInput = {
  name: string;
  description: string | null;
  purchased_quantity: number;
  total_paid: number;
  stock_quantity: number;
  sale_price: number;
  is_active: boolean;
  sort_order: number;
  card_x: number;
  card_y: number;
  card_w: number;
  card_h: number;
  print_size: string | null;
};

function readProduct(formData: FormData, isNew: boolean): { value?: ProductInput; error?: string } {
  const text = (name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);
  const name = text("name", 160);
  if (!name) return { error: "Product name is required." };

  const purchased = parseQuantity(text("purchasedQuantity", 7));
  if (purchased === null) return { error: "Pieces bought must be a whole number." };
  const totalPaid = parseMoney(text("totalPaid", 20));
  if (totalPaid === null) return { error: "Total paid must be an amount, e.g. 15,20." };
  const salePrice = parseMoney(text("salePrice", 20));
  if (salePrice === null) return { error: "Sale price must be an amount, e.g. 1,50." };

  // A new product starts with everything bought in stock unless told otherwise.
  const stockRaw = text("stockQuantity", 7);
  const stock = stockRaw === "" && isNew ? purchased : parseQuantity(stockRaw);
  if (stock === null) return { error: "Pieces in stock must be a whole number." };

  return {
    value: {
      name,
      description: text("description", 800) || null,
      purchased_quantity: purchased,
      total_paid: totalPaid,
      stock_quantity: stock,
      sale_price: salePrice,
      is_active: formData.get("isActive") === "on",
      sort_order: Number.parseInt(text("sortOrder", 6), 10) || 0,
      ...cardPlacementInput(formData),
      print_size: text("printSize", 40) || null,
    },
  };
}

function cardPlacementInput(formData: FormData) {
  const percent = (name: string, fallback: number) => {
    const value = Number(formData.get(name));
    return Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), 100) * 100) / 100 : fallback;
  };
  const place = cardPlacement({
    card_x: percent("cardX", 25),
    card_y: percent("cardY", 12),
    card_w: Math.max(percent("cardW", 50), 1),
    card_h: formData.get("cardH") === null ? null : Math.max(percent("cardH", 70), 1),
  });
  return { card_x: place.left, card_y: place.top, card_w: place.width, card_h: place.height };
}

/**
 * Resize an uploaded picture to a WebP of at most 1024 px under shop/<id>/
 * and return its key. The main photo and its front layer go through the same
 * resize, so they stay aligned; transparency is kept.
 */
async function storeProductImage(productId: string, file: File): Promise<{ key?: string; error?: string }> {
  if (!IMAGE_TYPES.includes(file.type)) return { error: "The image must be a JPG, PNG or WebP." };
  if (file.size > IMAGE_MAX_BYTES) return { error: "The image is larger than 5 MB." };
  const webp = await sharp(Buffer.from(await file.arrayBuffer()))
    .rotate()
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 })
    .toBuffer();
  const key = `shop/${productId}/${randomUUID()}.webp`;
  const stored = await putStoredObject(key, webp, "image/webp");
  if (!stored) return { error: "The image could not be stored." };
  return { key };
}

function pickedImage(formData: FormData, field = "image"): File | null {
  const file = formData.get(field);
  return file instanceof File && file.size > 0 ? file : null;
}

function pickedImages(formData: FormData, field: string): File[] {
  return formData.getAll(field).filter((file): file is File => file instanceof File && file.size > 0);
}

const MAX_EXTRA_IMAGES = 8;

/** Store the extra photos picked in the form; keys of the ones stored, in order. */
async function storeExtraImages(productId: string, files: File[]): Promise<{ keys: string[]; error?: string }> {
  const keys: string[] = [];
  for (const file of files) {
    const stored = await storeProductImage(productId, file);
    if (!stored.key) {
      await Promise.all(keys.map((key) => deleteStoredObject(key).catch(() => {})));
      return { keys: [], error: stored.error };
    }
    keys.push(stored.key);
  }
  return { keys };
}

function revalidateShop() {
  revalidatePath("/admin/shop");
  revalidatePath("/", "layout");
}

export async function createShopProductAction(_state: { error?: string } | undefined, formData: FormData) {
  const { admin } = await requireAdmin();
  const { value, error } = readProduct(formData, true);
  if (!value) return { error };

  const id = randomUUID();
  let imageKey: string | null = null;
  const image = pickedImage(formData);
  if (image) {
    const stored = await storeProductImage(id, image);
    if (!stored.key) return { error: stored.error };
    imageKey = stored.key;
  }

  const front = pickedImage(formData, "frontImage");
  let frontKey: string | null = null;
  if (front) {
    const stored = await storeProductImage(id, front);
    if (!stored.key) return { error: stored.error };
    frontKey = stored.key;
  }
  const extras = await storeExtraImages(id, pickedImages(formData, "extraImages").slice(0, MAX_EXTRA_IMAGES));
  if (extras.error) return { error: extras.error };

  const { error: insertError } = await admin
    .from("shop_products")
    .insert({ id, ...value, image_key: imageKey, front_image_key: frontKey, extra_image_keys: extras.keys });
  if (insertError) {
    const stored = [imageKey, frontKey, ...extras.keys].filter((key): key is string => Boolean(key));
    await Promise.all(stored.map((key) => deleteStoredObject(key).catch(() => {})));
    return { error: insertError.message };
  }
  revalidateShop();
  redirect("/admin/shop?saved=1");
}

export async function updateShopProductAction(productId: string, _state: { error?: string } | undefined, formData: FormData) {
  const { admin } = await requireAdmin();
  const existing = await getProduct(productId);
  if (!existing) return { error: "Product not found." };
  const { value, error } = readProduct(formData, false);
  if (!value) return { error };

  let imageKey = existing.image_key;
  const oldKey = isShopImageKey(existing.image_key, productId) ? existing.image_key : null;
  const image = pickedImage(formData);
  if (image) {
    const stored = await storeProductImage(productId, image);
    if (!stored.key) return { error: stored.error };
    imageKey = stored.key;
  } else if (formData.get("removeImage") === "on") {
    imageKey = null;
  }

  // Front layer: replace, remove or keep.
  let frontKey = existing.front_image_key;
  const front = pickedImage(formData, "frontImage");
  if (front) {
    const stored = await storeProductImage(productId, front);
    if (!stored.key) return { error: stored.error };
    frontKey = stored.key;
  } else if (formData.get("removeFront") === "on") {
    frontKey = null;
  }

  // Extra photos: drop the ticked ones, append the new ones.
  const removeExtra = new Set(formData.getAll("removeExtra").map(String));
  const keptExtras = existing.extra_image_keys.filter((key) => !removeExtra.has(key));
  const added = await storeExtraImages(
    productId,
    pickedImages(formData, "extraImages").slice(0, Math.max(MAX_EXTRA_IMAGES - keptExtras.length, 0)),
  );
  if (added.error) return { error: added.error };
  const extraKeys = [...keptExtras, ...added.keys];

  const { error: updateError } = await admin
    .from("shop_products")
    .update({
      ...value,
      image_key: imageKey,
      front_image_key: frontKey,
      extra_image_keys: extraKeys,
      updated_at: new Date().toISOString(),
    })
    .eq("id", productId);
  if (updateError) return { error: updateError.message };
  const gone = [
    oldKey && oldKey !== imageKey ? oldKey : null,
    existing.front_image_key && existing.front_image_key !== frontKey ? existing.front_image_key : null,
    ...existing.extra_image_keys.filter((key) => removeExtra.has(key)),
  ].filter((key): key is string => isShopImageKey(key, productId));
  await Promise.all(gone.map((key) => deleteStoredObject(key).catch(() => {})));

  revalidateShop();
  redirect("/admin/shop?saved=1");
}

export async function setShopProductActiveAction(productId: string, active: boolean) {
  const { admin } = await requireAdmin();
  const { error } = await admin
    .from("shop_products")
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", productId);
  if (error) throw new Error(error.message);
  revalidateShop();
}

export async function deleteShopProductAction(productId: string) {
  const { admin } = await requireAdmin();
  const existing = await getProduct(productId);
  // Orders keep their copied name and price; their product_id becomes null.
  const { error } = await admin.from("shop_products").delete().eq("id", productId);
  if (error) throw new Error(error.message);
  if (existing) {
    const keys = [existing.image_key, existing.front_image_key, ...existing.extra_image_keys];
    await Promise.all(
      keys.filter((key): key is string => isShopImageKey(key, productId)).map((key) => deleteStoredObject(key).catch(() => {})),
    );
  }
  revalidateShop();
}

/**
 * Move an order to a new status, taking its pieces out of stock when it is
 * confirmed or delivered and putting them back when it is cancelled.
 */
export async function setShopOrderStatusAction(orderId: string, status: ShopOrderStatus) {
  const { admin } = await requireAdmin();
  if (!(ORDER_STATUSES as readonly string[]).includes(status)) throw new Error("Unknown status.");

  const { data: row } = await admin.from("shop_orders").select("*").eq("id", orderId).maybeSingle();
  if (!row) throw new Error("Order not found.");
  const order = row as ShopOrder;

  const { delta, reserved } = stockChangeForStatus(order, status);
  if (delta !== 0 && order.product_id) {
    const product = await getProduct(order.product_id);
    if (product) {
      const nextStock = product.stock_quantity + delta;
      if (nextStock < 0) {
        throw new Error(`Only ${product.stock_quantity} in stock; this order needs ${order.quantity}.`);
      }
      const { data: moved, error: stockError } = await admin
        .from("shop_products")
        .update({ stock_quantity: nextStock, updated_at: new Date().toISOString() })
        .eq("id", product.id)
        .eq("stock_quantity", product.stock_quantity) // nobody changed it meanwhile
        .select("id");
      if (stockError) throw new Error(stockError.message);
      if (!moved?.length) throw new Error("The stock changed meanwhile. Reload and try again.");
    }
  }

  const { error } = await admin
    .from("shop_orders")
    .update({
      status,
      stock_reserved: order.product_id ? reserved : false,
      // Cash on delivery is paid to the courier on delivery: a delivered COD
      // order no longer reads "unpaid" in the totals.
      ...(status === "delivered" && order.payment_method === "cod" && order.payment_status === "unpaid"
        ? { payment_status: "paid" }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
  revalidateShop();
}

/** Move an order's pieces in or out of stock; refuses to go below zero. */
async function moveStock(admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>, productId: string, delta: number) {
  if (delta === 0) return;
  const product = await getProduct(productId);
  if (!product) return; // product deleted: nothing to give back or take
  const next = product.stock_quantity + delta;
  if (next < 0) throw new Error(`Only ${product.stock_quantity} in stock.`);
  const { data: moved, error } = await admin
    .from("shop_products")
    .update({ stock_quantity: next, updated_at: new Date().toISOString() })
    .eq("id", productId)
    .eq("stock_quantity", product.stock_quantity)
    .select("id");
  if (error) throw new Error(error.message);
  if (!moved?.length) throw new Error("The stock changed meanwhile. Reload and try again.");
}

/**
 * Change an order's pieces, price per piece or note. When the order already
 * holds stock (confirmed or delivered), the difference in pieces moves too.
 */
export async function updateShopOrderAction(
  orderId: string,
  input: { quantity: string; unitPrice: string; note: string },
): Promise<{ error?: string }> {
  const { admin } = await requireAdmin();
  const { data: row } = await admin.from("shop_orders").select("*").eq("id", orderId).maybeSingle();
  if (!row) return { error: "Order not found." };
  const order = row as ShopOrder;

  const quantity = parseQuantity(input.quantity);
  if (!quantity || quantity < 1 || quantity > MAX_ORDER_QUANTITY) return { error: "Pieces must be a whole number from 1." };
  const unitPrice = parseMoney(input.unitPrice);
  if (unitPrice === null) return { error: "Price per piece must be an amount, e.g. 8,00." };
  const note = input.note.trim().slice(0, 600) || null;

  try {
    if (order.stock_reserved && order.product_id && quantity !== order.quantity) {
      await moveStock(admin, order.product_id, order.quantity - quantity);
    }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Stock could not be changed." };
  }

  const { error } = await admin
    .from("shop_orders")
    .update({ quantity, unit_price: unitPrice, note, updated_at: new Date().toISOString() })
    .eq("id", orderId);
  if (error) return { error: error.message };
  revalidateShop();
  return {};
}

/** Delete an order for good: pieces it held go back to stock, its card file is removed. */
export async function deleteShopOrderAction(orderId: string) {
  const { admin } = await requireAdmin();
  const { data: row } = await admin.from("shop_orders").select("*").eq("id", orderId).maybeSingle();
  if (!row) return;
  const order = row as ShopOrder;
  if (order.stock_reserved && order.product_id) await moveStock(admin, order.product_id, order.quantity);
  const { error } = await admin.from("shop_orders").delete().eq("id", orderId);
  if (error) throw new Error(error.message);
  if (isOrderCardKey(order.card_image_key, order.id)) await deleteStoredObject(order.card_image_key).catch(() => {});
  revalidateShop();
}

export type PlaceOrderState =
  | {
      error?: string;
      /** Which delivery field is missing, when error is "delivery". */
      field?: string;
      ok?: boolean;
      /** For a card payment: the Whop checkout to open. */
      checkout?: { checkoutConfiguration: string; url: string; environment: "production" | "sandbox" };
    }
  | undefined;

const CARD_MAX_BYTES = 5 * 1024 * 1024; // under the 6 MB server-action body limit

/**
 * A customer orders pieces of one product with their own QR card in it, from
 * their event's QR card page. The card arrives as the PNG their browser drew
 * (the same image as the card download) and is stored with the order for
 * printing. Nothing is charged here: the order lands in /admin/shop and the
 * admin gets in touch about payment and delivery. Only the event's owner, on
 * a paid plan, may order.
 */
export async function placeShopOrderAction(productId: string, slug: string, formData: FormData): Promise<PlaceOrderState> {
  const { user } = await getRequiredUser();
  const admin = createSupabaseAdminClient();
  if (!admin) return { error: "unavailable" };

  const { data: profile } = await admin
    .from("users")
    .select("role, subscription_status, email")
    .eq("id", user.id)
    .maybeSingle();
  if (!canUseShop(profile as Pick<UserRecord, "role" | "subscription_status"> | null)) return { error: "not_allowed" };

  // The event must be this user's own; the slug comes from the page.
  const { data: event } = await admin
    .from("events")
    .select("id, title, owner_user_id")
    .eq("slug", slug)
    .eq("owner_user_id", user.id)
    .maybeSingle();
  if (!event) return { error: "unavailable" };

  const quantity = parseQuantity(String(formData.get("quantity") ?? ""));
  if (!quantity || quantity < 1 || quantity > MAX_ORDER_QUANTITY) return { error: "quantity" };

  const method = String(formData.get("paymentMethod") ?? "cod");
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) return { error: "failed" };
  if (method === "whop" && !hasWhop) return { error: "payment_unavailable" };
  const delivery = readDelivery({
    name: formData.get("shipName"),
    phone: formData.get("shipPhone"),
    address: formData.get("shipAddress"),
    city: formData.get("shipCity"),
    postal: formData.get("shipPostal"),
  });
  if (!delivery.value) return { error: "delivery", field: delivery.missing };

  const product = await getProduct(productId);
  if (!product || !product.is_active || product.sale_price <= 0) return { error: "unavailable" };
  if (quantity > product.stock_quantity) return { error: "stock" };

  // The card for printing: must be a real image, re-encoded so nothing else rides along.
  const cardFile = formData.get("card");
  if (!(cardFile instanceof File) || cardFile.size === 0 || cardFile.size > CARD_MAX_BYTES) return { error: "card" };
  let cardPng: Buffer;
  try {
    cardPng = await sharp(Buffer.from(await cardFile.arrayBuffer()))
      .resize(2480, 2480, { fit: "inside", withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch {
    return { error: "card" };
  }

  const orderId = randomUUID();
  const cardKey = `shop-orders/${orderId}/kartica.png`;
  const stored = await putStoredObject(cardKey, cardPng, "image/png");
  if (!stored) return { error: "failed" };

  const note = String(formData.get("note") ?? "").trim().slice(0, 600) || null;

  const { error } = await admin.from("shop_orders").insert({
    id: orderId,
    product_id: product.id,
    product_name: product.name,
    unit_price: product.sale_price,
    quantity,
    user_id: user.id,
    customer_email: (profile as { email?: string | null } | null)?.email ?? user.email ?? null,
    note,
    event_id: event.id,
    event_title: event.title,
    card_image_key: cardKey,
    payment_method: method,
    payment_status: method === "whop" ? "pending" : "unpaid",
    shipping_fee: SHIPPING_FEE_KM,
    ship_name: delivery.value.name,
    ship_phone: delivery.value.phone,
    ship_address: delivery.value.address,
    ship_city: delivery.value.city,
    ship_postal: delivery.value.postal || null,
  });
  if (error) {
    console.error("[shop] order failed", error.message);
    await deleteStoredObject(cardKey).catch(() => {});
    return { error: "failed" };
  }

  revalidatePath("/admin/shop");
  revalidatePath("/", "layout");
  if (method !== "whop") return { ok: true };

  // Card: a Whop checkout for exactly this order's total. The order already
  // exists as "awaiting payment"; the webhook marks it paid.
  try {
    const checkout = await createWhopShopCheckout({
      orderId,
      amountKm: orderTotal({ unit_price: product.sale_price, quantity, shipping_fee: SHIPPING_FEE_KM }),
      title: `Stalak s karticom (${quantity} kom)`,
      redirectUrl: absoluteUrl(`/bs/dashboard/events/${encodeURIComponent(slug)}/qr/stalci?paid=1`),
    });
    await admin.from("shop_orders").update({ whop_checkout_id: checkout.id }).eq("id", orderId);
    return {
      ok: true,
      checkout: { checkoutConfiguration: checkout.id, url: checkout.url, environment: env.whopEnvironment },
    };
  } catch (cause) {
    console.error("[shop] whop checkout failed", cause instanceof Error ? cause.message : cause);
    // Keep the order: the owner can still settle it by hand or switch it to delivery payment.
    await admin.from("shop_orders").update({ payment_status: "unpaid" }).eq("id", orderId);
    return { error: "payment_failed" };
  }
}
