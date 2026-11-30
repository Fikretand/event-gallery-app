import Link from "next/link";
import { notFound } from "next/navigation";

import { requireAdminPage } from "@/lib/admin-guard";
import { getProduct, isShopImageKey } from "@/lib/shop";
import { updateShopProductAction } from "@/lib/shop-actions";
import { createSignedDownloadUrl } from "@/lib/storage";

import { ProductForm } from "../product-form";

export default async function EditShopProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();
  const imageUrl = isShopImageKey(product.image_key, product.id) ? await createSignedDownloadUrl(product.image_key) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Link href="/admin/shop" className="hover:text-ink">Shop</Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">{product.name}</span>
      </div>
      <h1 className="app-title text-ink">Edit product</h1>
      <ProductForm action={updateShopProductAction.bind(null, product.id)} product={product} imageUrl={imageUrl} submitLabel="Save changes" />
    </div>
  );
}
