"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";

import { getRequiredUser } from "@/lib/auth";
import {
  MAX_ORDER_QUANTITY,
  ORDER_STATUSES,
  canUseShop,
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
    },
  };
}

/** Resize the uploaded picture to a 900 px WebP under shop/<id>/ and return its key. */
async function storeProductImage(productId: string, file: File): Promise<{ key?: string; error?: string }> {
  if (!IMAGE_TYPES.includes(file.type)) return { error: "The image must be a JPG, PNG or WebP." };
  if (file.size > IMAGE_MAX_BYTES) return { error: "The image is larger than 5 MB." };
  const webp = await sharp(Buffer.from(await file.arrayBuffer()))
    .rotate()
    .resize(900, 900, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  const key = `shop/${productId}/${randomUUID()}.webp`;
  const stored = await putStoredObject(key, webp, "image/webp");
  if (!stored) return { error: "The image could not be stored." };
  return { key };
}

function pickedImage(formData: FormData): File | null {
  const file = formData.get("image");
  return file instanceof File && file.size > 0 ? file : null;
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

  const { error: insertError } = await admin.from("shop_products").insert({ id, ...value, image_key: imageKey });
  if (insertError) {
    if (imageKey) await deleteStoredObject(imageKey).catch(() => {});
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

  const { error: updateError } = await admin
    .from("shop_products")
    .update({ ...value, image_key: imageKey, updated_at: new Date().toISOString() })
    .eq("id", productId);
  if (updateError) return { error: updateError.message };
  if (oldKey && oldKey !== imageKey) await deleteStoredObject(oldKey).catch(() => {});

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
  if (existing && isShopImageKey(existing.image_key, productId)) await deleteStoredObject(existing.image_key).catch(() => {});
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
    .update({ status, stock_reserved: order.product_id ? reserved : false, updated_at: new Date().toISOString() })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
  revalidateShop();
}

export type PlaceOrderState = { error?: string; ok?: boolean } | undefined;

/**
 * A customer asks for pieces of one product. Nothing is charged here: the
 * order lands in /admin/shop and the admin gets in touch to arrange payment
 * and delivery. Only accounts that paid for a plan may order.
 */
export async function placeShopOrderAction(productId: string, _state: PlaceOrderState, formData: FormData): Promise<PlaceOrderState> {
  const { user } = await getRequiredUser();
  const admin = createSupabaseAdminClient();
  if (!admin) return { error: "unavailable" };

  const { data: profile } = await admin
    .from("users")
    .select("role, subscription_status, email")
    .eq("id", user.id)
    .maybeSingle();
  if (!canUseShop(profile as Pick<UserRecord, "role" | "subscription_status"> | null)) return { error: "not_allowed" };

  const quantity = parseQuantity(String(formData.get("quantity") ?? ""));
  if (!quantity || quantity < 1 || quantity > MAX_ORDER_QUANTITY) return { error: "quantity" };

  const product = await getProduct(productId);
  if (!product || !product.is_active || product.sale_price <= 0) return { error: "unavailable" };
  if (quantity > product.stock_quantity) return { error: "stock" };

  const note = String(formData.get("note") ?? "").trim().slice(0, 600) || null;

  const { error } = await admin.from("shop_orders").insert({
    product_id: product.id,
    product_name: product.name,
    unit_price: product.sale_price,
    quantity,
    user_id: user.id,
    customer_email: (profile as { email?: string | null } | null)?.email ?? user.email ?? null,
    note,
  });
  if (error) {
    console.error("[shop] order failed", error.message);
    return { error: "failed" };
  }
  revalidatePath("/admin/shop");
  return { ok: true };
}
