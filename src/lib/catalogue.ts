import { deriveVariant } from "@/lib/variants";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { groupCards } from "@/lib/products";
import type { FilterGroup } from "@/components/catalogue/Filters";
import type { ProductCardData } from "@/components/catalogue/ProductCard";
import { filterSamples, sampleCategoryName, sampleGroups, sampleToCard } from "@/data/sample-catalogue";

export type Search = Record<string, string | string[] | undefined>;
const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export const SORTS: Record<string, Prisma.ProductOrderByWithRelationInput> = {
  relevance: { updatedAt: "desc" },
  newest: { createdAt: "desc" },
  "price-asc": { priceCents: "asc" },
  "price-desc": { priceCents: "desc" },
  name: { name: "asc" },
};

export type CatalogueResult = {
  groups: FilterGroup[];
  cards: ProductCardData[];
  sort: string;
  category: string[];
  activeCategory?: string;
  activeTypology?: string;
  page: number;
  pages: number;
  total: number;
};

/**
 * Reads the filter / sort / page search params and loads one page of products, either from the
 * database or (while it has no published products) from the static sample catalogue.
 */
/**
 * Published products, asked of the database directly (not through tryDb): a slow answer must not
 * switch the catalogue to the sample data, which would show "no products" for real brands.
 * Retries twice; if the database still fails, the error page offers to try again.
 */
async function countPublished(): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.product.count({ where: { published: true } });
    } catch (e) {
      if (!process.env.DATABASE_URL) return 0; // no database configured: sample catalogue
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
}

export async function loadCatalogue(sp: Search, opts: { saleOnly?: boolean; perPage?: number } = {}): Promise<CatalogueResult> {
  const perPage = opts.perPage ?? 8; // 3 + 2 + 3 cards per page (Figma outlet grid)
  const category = list(sp.category);
  const typology = list(sp.typology);
  const brand = list(sp.brand);
  const material = list(sp.material);
  const display = list(sp.display);
  const availability = list(sp.availability);
  const features = list(sp.features);
  const min = Number(sp.min) || undefined;
  const max = Number(sp.max) || undefined;
  const sort = typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "relevance";
  const page = Math.max(1, Number(sp.page) || 1);

  const scope: Prisma.ProductWhereInput = {
    published: true,
    ...(opts.saleOnly ? { salePriceCents: { not: null } } : {}),
    ...(category.length ? { category: { slug: { in: category } } } : {}),
  };
  const where: Prisma.ProductWhereInput = {
    ...scope,
    ...(typology.length ? { typology: { in: typology } } : {}),
    ...(brand.length ? { brand: { in: brand } } : {}),
    ...(material.length ? { material: { in: material } } : {}),
    ...(display.length === 1 ? { inShowroom: display[0] === "In showroom" } : {}),
    ...(availability.includes("In stock") ? { inStock: true } : {}),
    ...(min || max ? { priceCents: { ...(min ? { gte: min * 100 } : {}), ...(max ? { lte: max * 100 } : {}) } } : {}),
  };

  const hasProducts = (await countPublished()) > 0;

  let groups: FilterGroup[] = [];
  let cards: ProductCardData[] = [];
  let total = 0;
  let activeCategory: string | undefined;

  if (hasProducts) {
    // Every matching variant is listed with a few light fields only, collapsed to one card per group
    // (the first match represents the group, so a colour filter shows the matching colour's photo);
    // full rows and photos are then loaded for the groups on this page alone, so the page stays fast
    // however large the catalogue grows.
    const [light, categories, typologies, brands, materials, stocked] = await Promise.all([
      db.product.findMany({
        where,
        orderBy: SORTS[sort],
        select: { id: true, groupKey: true, name: true, brand: true, typology: true, sku: true },
      }),
      db.category.findMany({ orderBy: { sort: "asc" }, where: { products: { some: { published: true } } } }),
      db.product.findMany({ where: { ...scope, typology: { not: null } }, distinct: ["typology"], select: { typology: true } }),
      db.product.findMany({ where: { ...scope, brand: { not: null } }, distinct: ["brand"], select: { brand: true } }),
      db.product.groupBy({ by: ["material"], where: { ...scope, material: { not: null } }, _count: { _all: true }, orderBy: { _count: { material: "desc" } } }),
      db.product.count({ where: { ...scope, inStock: true } }),
    ]);
    // the material filter is useful only for short, shared values ("brass", "oak"), not for whole specification lines
    const materialOptions = materials
      .map((m) => ({ value: (m.material ?? "").trim(), count: m._count._all }))
      .filter((m) => m.value && m.value.length <= 28 && !/[/;:()]/.test(m.value) && m.count >= 2)
      .slice(0, 20)
      .map((m) => m.value)
      .sort((a, b) => a.localeCompare(b));
    groups = [
      { key: "typology", label: "Typology", options: typologies.map((t) => t.typology!).filter(Boolean) },
      { key: "brand", label: "Brands", options: brands.map((b) => b.brand!).filter(Boolean) },
      { key: "availability", label: "Availability", options: stocked ? ["In stock"] : [] },
      { key: "display", label: "On display", options: ["In showroom", "Online only"] },
      { key: "material", label: "Material", options: materialOptions },
    ].filter((g) => g.options.length > 0);
    const categoryLabel = new Map(categories.map((c) => [c.slug, c.name]));
    activeCategory = category.length === 1 ? categoryLabel.get(category[0]) : undefined;
    // rows saved before the variants feature have no stored key: their description can hold the colour temperature
    const legacy = light.filter((p) => !p.groupKey).map((p) => p.id);
    const descriptions = new Map(
      legacy.length ? (await db.product.findMany({ where: { id: { in: legacy } }, select: { id: true, description: true } })).map((d) => [d.id, d.description]) : []
    );
    const order: string[] = [];
    const members = new Map<string, string[]>();
    for (const p of light) {
      const key = p.groupKey ?? deriveVariant({ ...p, description: descriptions.get(p.id) ?? "" }).groupKey;
      if (!members.has(key)) {
        members.set(key, []);
        order.push(key);
      }
      members.get(key)!.push(p.id);
    }
    total = order.length;
    const pageIds = order.slice((page - 1) * perPage, page * perPage).flatMap((k) => members.get(k)!);
    const position = new Map(light.map((p, i) => [p.id, i]));
    const products = pageIds.length
      ? (
          await db.product.findMany({
            where: { id: { in: pageIds } },
            include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
          })
        ).sort((a, b) => position.get(a.id)! - position.get(b.id)!)
      : [];
    cards = groupCards(products);
  } else {
    // No published products yet: static catalogue so the filters, grid and pagination can be exercised.
    groups = sampleGroups(category, opts.saleOnly);
    activeCategory = category.length === 1 ? sampleCategoryName(category[0]) : undefined;
    const all = filterSamples({ category, typology, brand, material, display, features, min, max, sort, saleOnly: opts.saleOnly });
    total = all.length;
    cards = all.slice((page - 1) * perPage, page * perPage).map(sampleToCard);
  }

  return {
    groups,
    cards,
    sort,
    category,
    activeCategory,
    activeTypology: typology.length === 1 ? typology[0] : undefined,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    total,
  };
}
