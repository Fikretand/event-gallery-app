import Link from "next/link";
import { notFound } from "next/navigation";

import { requireAdminPage } from "@/lib/admin-guard";
import { getProduct, withImageUrls } from "@/lib/shop";
import { updateShopProductAction } from "@/lib/shop-actions";

import { ProductForm } from "../product-form";

export default async function EditShopProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const found = await getProduct(id);
  if (!found) notFound();
  const [product] = await withImageUrls([found]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Link href="/admin/shop" className="hover:text-ink">Shop</Link>
        <span aria-hidden="true">/</span>
        <span className="text-ink">{product.name}</span>
      </div>
      <h1 className="app-title text-ink">Edit product</h1>
      <ProductForm
        action={updateShopProductAction.bind(null, product.id)}
        product={product}
        imageUrl={product.imageUrl}
        frontUrl={product.frontUrl}
        extraUrls={product.extraUrls}
        submitLabel="Save changes"
      />
    </div>
  );
}
