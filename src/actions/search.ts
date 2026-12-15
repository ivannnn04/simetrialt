"use server";

import { db, tryDb } from "@/lib/db";
import { groupCards, searchSampleProducts } from "@/lib/products";
import { deriveVariant } from "@/lib/variants";
import type { ProductCardData } from "@/components/catalogue/ProductCard";

/** Header search: published products whose name, brand, typology or category match the query. */
export async function searchProducts(query: string): Promise<ProductCardData[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const cards = await tryDb("searchProducts", async () => {
    // A category join inside the OR made Postgres scan all 260 000 products (3–6 s, the search timed out and showed
    // "No results"). The few matching categories are looked up first and added as plain ids, so the trigram indexes
    // on name / sku / variantLabel / brand / typology can be used (≈0.3 s).
    const cats = await db.category.findMany({ where: { name: { contains: q, mode: "insensitive" } }, select: { id: true }, take: 20 });
    const where = {
      published: true,
      OR: [
        { name: { contains: q, mode: "insensitive" as const } },
        { sku: { contains: q, mode: "insensitive" as const } },
        { variantLabel: { contains: q, mode: "insensitive" as const } },
        { brand: { contains: q, mode: "insensitive" as const } },
        { typology: { contains: q, mode: "insensitive" as const } },
        ...(cats.length ? [{ categoryId: { in: cats.map((c) => c.id) } }] : []),
      ],
    };
    // 12 cards = 12 designs (groups), not the first 60 products: a design with hundreds of variants (In Vitro bollard,
    // rod suspension…) used to fill the whole page and push every other match out of the results
    const groups = await db.product.groupBy({
      by: ["groupKey"],
      where,
      _count: { _all: true },
      _min: { priceCents: true },
      _max: { priceCents: true, updatedAt: true },
      orderBy: { _max: { updatedAt: "desc" } },
      take: 12,
    });
    const out: ProductCardData[] = [];
    for (const g of groups) {
      if (!g.groupKey) continue;
      const rep = await db.product.findFirst({
        where: { ...where, groupKey: g.groupKey },
        orderBy: { priceCents: "asc" },
        include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
      });
      if (!rep) continue;
      const card = groupCards([rep])[0];
      out.push(
        g._count._all > 1
          ? { ...card, name: deriveVariant(rep).baseName || rep.name, options: g._count._all, fromPrice: g._min.priceCents !== g._max.priceCents }
          : card
      );
    }
    return out;
  });
  if (cards && cards.length > 0) return cards;
  // No real products yet (or DB down): fall back to the placeholder catalogue.
  return searchSampleProducts(q);
}
