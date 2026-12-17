import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { fillDescriptions } from "@/lib/product-text";
import { ProductForm } from "@/components/ProductForm";
import { ProductAccessories } from "@/components/admin/ProductAccessories";

export default async function EditProduct({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireEditor();
  const { id } = await params;
  const [product, categories] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: { images: { orderBy: { sort: "asc" } } },
    }),
    db.category.findMany({ orderBy: { sort: "asc" } }),
  ]);
  if (!product) notFound();
  await fillDescriptions([product]);
  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Redaguoti: {product.name}</h1>
      <ProductForm product={product} categories={categories} />
      <ProductAccessories productId={product.id} />
    </div>
  );
}
