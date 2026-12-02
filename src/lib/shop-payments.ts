import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ShopOrder } from "@/lib/shop-shared";

/**
 * Whop payments for stand orders, applied by the Whop webhook. A stand order
 * is recognised by `metadata.shopOrderId` on the payment (copied from its
 * checkout configuration); these never touch the account's subscription.
 */

export function shopOrderIdFrom(metadata: Record<string, unknown> | null | undefined): string | null {
  const value = metadata?.shopOrderId;
  return typeof value === "string" && /^[0-9a-f-]{36}$/.test(value) ? value : null;
}

/** Move an order's pieces in or out of stock without going below zero. */
async function adjustStock(productId: string, delta: number) {
  const admin = createSupabaseAdminClient();
  if (!admin || delta === 0) return;
  const { data } = await admin.from("shop_products").select("stock_quantity").eq("id", productId).maybeSingle();
  if (!data) return;
  const next = Math.max(0, Number(data.stock_quantity) + delta);
  if (Number(data.stock_quantity) + delta < 0) {
    console.error("[shop-payment] paid order is more than the stock", { productId, stock: data.stock_quantity, delta });
  }
  await admin.from("shop_products").update({ stock_quantity: next, updated_at: new Date().toISOString() }).eq("id", productId);
}

/**
 * The order was paid: mark it paid and confirmed, and take its pieces out of
 * stock. Safe to run twice (Whop retries): a paid order is left alone.
 */
export async function markShopOrderPaid(orderId: string, paymentId: string | null): Promise<string> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Admin client unavailable.");
  const { data } = await admin.from("shop_orders").select("*").eq("id", orderId).maybeSingle();
  const order = data as ShopOrder | null;
  if (!order) return "order not found";
  if (order.payment_status === "paid") return "already paid";

  const { error } = await admin
    .from("shop_orders")
    .update({
      payment_status: "paid",
      paid_at: new Date().toISOString(),
      whop_payment_id: paymentId,
      status: order.status === "new" ? "confirmed" : order.status,
      stock_reserved: Boolean(order.product_id) || order.stock_reserved,
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
  if (order.product_id && !order.stock_reserved) await adjustStock(order.product_id, -order.quantity);
  return "paid";
}

/** A full refund: the order is cancelled and any pieces it held go back. */
export async function markShopOrderRefunded(orderId: string): Promise<string> {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Admin client unavailable.");
  const { data } = await admin.from("shop_orders").select("*").eq("id", orderId).maybeSingle();
  const order = data as ShopOrder | null;
  if (!order) return "order not found";
  if (order.payment_status === "refunded") return "already refunded";
  const { error } = await admin
    .from("shop_orders")
    .update({ payment_status: "refunded", status: "cancelled", stock_reserved: false, updated_at: new Date().toISOString() })
    .eq("id", orderId);
  if (error) throw new Error(error.message);
  if (order.product_id && order.stock_reserved) await adjustStock(order.product_id, order.quantity);
  return "refunded";
}
