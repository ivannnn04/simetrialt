import { unstable_cache } from "next/cache";
import type { Category, Product, ProductImage } from "@prisma/client";
import { db, tryDb } from "@/lib/db";
import { formatPrice, shopPrice } from "@/lib/slug";
import { deriveVariant } from "@/lib/variants";
import type { ProductCardData } from "@/components/catalogue/ProductCard";

export type ProductWithRelations = Product & { category: Category | null; images: ProductImage[] };

export function toCard(p: ProductWithRelations): ProductCardData {
  const onSale = p.salePriceCents != null && p.salePriceCents < p.priceCents;
  return {
    id: p.id,
    // a variant ("Campus – Chair, upholstered seat, …") shows its product name; the options are on the product page
    name: p.groupKey ? deriveVariant(p).baseName || p.name : p.name,
    category: p.typology || (p.category?.name ?? ""),
    price: shopPrice(p.priceCents, p.currency),
    salePrice: onSale ? formatPrice(p.salePriceCents!, p.currency) : null,
    discount: onSale && p.priceCents > 0 ? Math.round((1 - p.salePriceCents! / p.priceCents) * 100) : null,
    href: `/catalogue/${p.slug}`,
    image: p.images[0]?.url ?? null,
    hoverImage: p.images[1]?.url ?? null,
    inStock: p.inStock,
    inShowroom: p.inShowroom,
    leadTime: p.leadTime,
  };
}

/**
 * One card per variant group, keeping the list order: the first product of a group represents
 * it, the card shows the group's base name, "from" the lowest price, and how many options exist.
 */
export function groupCards(products: ProductWithRelations[]): ProductCardData[] {
  const groups = new Map<string, ProductWithRelations[]>();
  for (const p of products) {
    // rows saved before the variants feature have no key yet: derive it from the name on the fly
    const key = p.groupKey ?? deriveVariant(p).groupKey;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()].map((members) => {
    const first = members[0];
    const card = toCard(first);
    if (members.length === 1) return card;
    const effective = (m: ProductWithRelations) => (m.salePriceCents != null && m.salePriceCents < m.priceCents ? m.salePriceCents : m.priceCents);
    const cheapest = members.reduce((a, b) => (effective(b) < effective(a) ? b : a));
    const samePrice = members.every((m) => effective(m) === effective(cheapest));
    return {
      ...card,
      name: deriveVariant(first).baseName || first.name,
      options: members.length,
      inStock: members.some((m) => m.inStock),
      fromPrice: !samePrice,
      price: shopPrice(cheapest.priceCents, cheapest.currency),
      salePrice: cheapest.salePriceCents != null && cheapest.salePriceCents < cheapest.priceCents ? formatPrice(cheapest.salePriceCents, cheapest.currency) : null,
      // the badge belongs to the price shown (the cheapest option), and a showroom piece among the options counts for the card
      discount: cheapest.salePriceCents != null && cheapest.salePriceCents < cheapest.priceCents && cheapest.priceCents > 0 ? Math.round((1 - cheapest.salePriceCents / cheapest.priceCents) * 100) : null,
      inShowroom: members.some((m) => m.inShowroom),
    };
  });
}

// Placeholder cards (Figma mock names) shown until the catalogue has enough published products.
export const SAMPLE_PRODUCTS: ProductCardData[] = [
  { id: "sample-1", name: "n35", category: "Lighting", price: "€5,000", href: "/catalogue/sample-1" },
  { id: "sample-2", name: "Okha Repose sofa", category: "Sofas", price: "€5,000", salePrice: "€4,250", discount: 15, href: "/catalogue/sample-2" },
  { id: "sample-3", name: "Okha Repose", category: "Tables", price: "€5,000", href: "/catalogue/sample-3" },
  { id: "sample-4", name: "Clay dining table", category: "Tables", price: "€3,900", href: "/catalogue/sample-4" },
  { id: "sample-5", name: "Halo pendant", category: "Lighting", price: "€1,280", href: "/catalogue/sample-5" },
  { id: "sample-6", name: "Lounge armchair", category: "Seating", price: "€2,150", salePrice: "€1,890", discount: 12, href: "/catalogue/sample-6" },
  { id: "sample-7", name: "Console 02", category: "Storage", price: "€2,700", href: "/catalogue/sample-7" },
  { id: "sample-8", name: "Arc floor lamp", category: "Lighting", price: "€960", href: "/catalogue/sample-8" },
  { id: "sample-9", name: "Modular sofa", category: "Sofas", price: "€7,400", href: "/catalogue/sample-9" },
  { id: "sample-10", name: "Bell table lamp", category: "Lighting", price: "€540", href: "/catalogue/sample-10" },
  { id: "sample-11", name: "Tripod floor lamp", category: "Lighting", price: "€1,150", salePrice: "€980", discount: 15, href: "/catalogue/sample-11" },
  { id: "sample-12", name: "Dome desk lamp", category: "Lighting", price: "€420", href: "/catalogue/sample-12" },
  { id: "sample-13", name: "Ginger wall lamp", category: "Lighting", price: "€690", href: "/catalogue/sample-13" },
  { id: "sample-14", name: "Paper pendant lamp", category: "Lighting", price: "€860", href: "/catalogue/sample-14" },
  { id: "sample-15", name: "Brass reading lamp", category: "Lighting", price: "€1,320", href: "/catalogue/sample-15" },
  { id: "sample-16", name: "Rechargeable lamp", category: "Lighting", price: "€310", href: "/catalogue/sample-16" },
];

/** Latest published products as cards, padded with samples up to `take`; never throws on DB outages. */
export async function getFeaturedProducts(take = 3): Promise<ProductCardData[]> {
  const products = await tryDb("getFeaturedProducts", () =>
    db.product.findMany({
      where: { published: true },
      orderBy: { updatedAt: "desc" },
      take,
      include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
    })
  );
  const cards: ProductCardData[] = (products ?? []).map(toCard);
  for (let i = 0; cards.length < take && i < SAMPLE_PRODUCTS.length; i++) cards.push(SAMPLE_PRODUCTS[i]);
  return cards;
}

export type HomeCategory = {
  slug: string;
  /** English category name (translate with `term`) */
  name: string;
  /** a product photo that stands for the category */
  image: string | null;
  /** the category's biggest product types, shown as a short list */
  typologies: string[];
};

const HOME_CATEGORIES: { slug: string; name: string }[] = [
  { slug: "furniture", name: "Furniture" },
  { slug: "lighting", name: "Lighting" },
  { slug: "decor", name: "Decor (Accessories)" },
];

/**
 * Reads the per-group summary (ProductGroupStat, the same table the catalogue lists from) instead of scanning the
 * products, and is cached for ten minutes: the products table has hundreds of thousands of rows.
 */
const readHomeCategories = unstable_cache(
  async (): Promise<HomeCategory[]> =>
    Promise.all(
      HOME_CATEGORIES.map(async (c) => {
        const [types, reps] = await Promise.all([
          db.$queryRaw<{ typology: string }[]>`
            SELECT s.typology FROM "ProductGroupStat" s
            WHERE s.typology IS NOT NULL AND s.typology <> 'Accessories' AND s."categoryId" = (SELECT id FROM "Category" WHERE slug = ${c.slug})
            GROUP BY s.typology ORDER BY COUNT(*) DESC LIMIT 4`,
          db.$queryRaw<{ rep: string }[]>`
            SELECT s."repNewest" AS rep FROM "ProductGroupStat" s
            WHERE s."categoryId" = (SELECT id FROM "Category" WHERE slug = ${c.slug}) AND COALESCE(s.typology, '') <> 'Accessories'
            ORDER BY s."maxUpdated" DESC LIMIT 40`,
        ]);
        const products = reps.length
          ? await db.product.findMany({
              where: { id: { in: reps.map((r) => r.rep) }, published: true, images: { some: {} } },
              select: { id: true, images: { orderBy: { sort: "asc" }, take: 1, select: { url: true } } },
            })
          : [];
        const byId = new Map(products.map((p) => [p.id, p.images[0]?.url ?? null]));
        const image = reps.map((r) => byId.get(r.rep)).find(Boolean) ?? null;
        return { ...c, image, typologies: types.map((x) => x.typology) };
      })
    ),
  ["home-categories"],
  { revalidate: 600, tags: ["catalogue"] }
);

/** The main catalogue categories for the home page: one photo and the main product types each. Never throws on DB outages. */
export async function getHomeCategories(): Promise<HomeCategory[]> {
  const rows = await tryDb("getHomeCategories", () => readHomeCategories());
  return rows ?? HOME_CATEGORIES.map((c) => ({ ...c, image: null, typologies: [] }));
}

/** Placeholder search over the sample catalogue (used until real products exist). */
export function searchSampleProducts(query: string): ProductCardData[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return SAMPLE_PRODUCTS.filter((p) => `${p.name} ${p.category}`.toLowerCase().includes(q));
}

export function relativeTime(date: Date): string {
  const diff = Date.now() - date.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export type BrandCatalogue = {
  /** the brand name exactly as stored on the products (used in catalogue links) */
  brandValue: string;
  /** one card per product group, newest first */
  cards: ProductCardData[];
  /** the brand's product types with a representative photo, for the "collections" strip */
  typologies: { typology: string; count: number; image: string | null }[];
  total: number;
};

/** Everything the website shows for one brand: its own products only. Empty when the brand has none yet. */
export async function getBrandCatalogue(brandName: string, take = 9): Promise<BrandCatalogue> {
  const products = await tryDb("getBrandCatalogue", () =>
    db.product.findMany({
      where: { published: true, brand: { equals: brandName, mode: "insensitive" } },
      orderBy: { updatedAt: "desc" },
      include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
    })
  );
  const list = products ?? [];
  const grouped = groupCards(list);
  const byType = new Map<string, { count: number; image: string | null }>();
  for (const p of list) {
    const key = p.typology?.trim();
    if (!key) continue;
    const cur = byType.get(key) ?? { count: 0, image: null };
    cur.count++;
    if (!cur.image && p.images[0]) cur.image = p.images[0].url;
    byType.set(key, cur);
  }
  return {
    brandValue: list[0]?.brand ?? brandName,
    cards: grouped.slice(0, take),
    typologies: [...byType.entries()].map(([typology, v]) => ({ typology, ...v })).sort((a, b) => b.count - a.count),
    total: grouped.length,
  };
}

/**
 * How many brands the catalogue carries, for the footer ("45+ brands"): distinct published brands, rounded down to a
 * multiple of five and shown with a plus. Cached for an hour; 0 when the database is not available (the line is hidden).
 */
export const getBrandCountLabel = unstable_cache(
  async (): Promise<string> => {
    const rows = await tryDb("brand count", () => db.$queryRaw<{ n: number }[]>`SELECT COUNT(DISTINCT brand)::int AS n FROM "ProductGroupStat" WHERE brand IS NOT NULL AND brand <> ''`);
    const n = rows?.[0]?.n ?? 0;
    return n >= 5 ? `${Math.floor(n / 5) * 5}+` : n > 0 ? String(n) : "";
  },
  ["brand-count-label"],
  { revalidate: 3600, tags: ["catalogue"] }
);
