"use server";

import { db, tryDb } from "@/lib/db";
import { groupCards, searchSampleProducts } from "@/lib/products";
import type { ProductCardData } from "@/components/catalogue/ProductCard";

/** Header search: published products whose name, brand, typology or category match the query. */
export async function searchProducts(query: string): Promise<ProductCardData[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const products = await tryDb("searchProducts", async () => {
    // A category join inside the OR made Postgres scan all 260 000 products (3–6 s, the search timed out and showed
    // "No results"). The few matching categories are looked up first and added as plain ids, so the trigram indexes
    // on name / sku / variantLabel / brand / typology can be used (≈0.3 s).
    const cats = await db.category.findMany({ where: { name: { contains: q, mode: "insensitive" } }, select: { id: true }, take: 20 });
    return db.product.findMany({
      where: {
        published: true,
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
          { variantLabel: { contains: q, mode: "insensitive" } },
          { brand: { contains: q, mode: "insensitive" } },
          { typology: { contains: q, mode: "insensitive" } },
          ...(cats.length ? [{ categoryId: { in: cats.map((c) => c.id) } }] : []),
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 60,
      include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
    });
  });
  if (products && products.length > 0) return groupCards(products).slice(0, 12);
  // No real products yet (or DB down): fall back to the placeholder catalogue.
  return searchSampleProducts(q);
}
