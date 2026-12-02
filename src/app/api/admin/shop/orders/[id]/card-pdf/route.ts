import { NextResponse } from "next/server";

import { getProduct, isOrderCardKey, type ShopOrder } from "@/lib/shop";
import { cardPrintPdf } from "@/lib/shop-print";
import { getStoredObjectBuffer } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * The card a customer ordered, as a print-ready PDF at the product's print
 * size (A4 when it names none). Admins only.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Not configured." }, { status: 500 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const { data: me } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "admin") return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { id } = await params;
  const { data: row } = await admin.from("shop_orders").select("*").eq("id", id).maybeSingle();
  const order = row as ShopOrder | null;
  if (!order || !isOrderCardKey(order.card_image_key, order.id)) {
    return NextResponse.json({ error: "No card on this order." }, { status: 404 });
  }

  const png = await getStoredObjectBuffer(order.card_image_key);
  if (!png) return NextResponse.json({ error: "Card file not found." }, { status: 404 });

  const product = order.product_id ? await getProduct(order.product_id) : null;
  const pdf = await cardPrintPdf(png, product?.print_size);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="kartica-${order.id.slice(0, 8)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
