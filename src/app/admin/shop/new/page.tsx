import Link from "next/link";

import { requireAdminPage } from "@/lib/admin-guard";
import { createShopProductAction } from "@/lib/shop-actions";

import { ProductForm } from "../product-form";

export default async function NewShopProductPage() {
  await requireAdminPage();
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Link href="/admin/shop" className="hover:text-ink">Shop</Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">New product</span>
      </div>
      <h1 className="app-title text-ink">New product</h1>
      <ProductForm action={createShopProductAction} submitLabel="Add product" />
    </div>
  );
}
