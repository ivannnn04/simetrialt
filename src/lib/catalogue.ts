import { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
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
      // only whether any product is published: one row, not a count of the whole catalogue
      return (await db.product.findFirst({ where: { published: true }, select: { id: true } })) ? 1 : 0;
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
    // One card per variant group. The groups are formed, sorted and paged by the database (GROUP BY), so a page
    // reads only its own groups however large the catalogue grows; the filter lists are cached for a few minutes.
    const [paged, options] = await Promise.all([
      pageOfGroups({ category, typology, brand, material, display, availability, min, max, saleOnly: !!opts.saleOnly }, sort, page, perPage),
      filterOptions(category, !!opts.saleOnly),
    ]);
    const { categories, typologies, brands, materialOptions, stocked } = options;
    groups = [
      { key: "typology", label: "Typology", options: typologies },
      { key: "brand", label: "Brands", options: brands },
      { key: "availability", label: "Availability", options: stocked ? ["In stock"] : [] },
      { key: "display", label: "On display", options: ["In showroom", "Online only"] },
      { key: "material", label: "Material", options: materialOptions },
    ].filter((g) => g.options.length > 0);
    const categoryLabel = new Map(categories.map((c) => [c.slug, c.name]));
    activeCategory = category.length === 1 ? categoryLabel.get(category[0]) : undefined;
    total = paged.total;
    const keys = paged.keys;
    const products = keys.length
      ? await db.product.findMany({
          // the matching members of this page's groups: a group key, or the id of a row saved without one
          where: { AND: [where, { OR: [{ groupKey: { in: keys } }, { groupKey: null, id: { in: keys } }] }] },
          orderBy: SORTS[sort],
          include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
        })
      : [];
    const rank = new Map(keys.map((k, i) => [k, i]));
    products.sort((a, b) => rank.get(a.groupKey ?? a.id)! - rank.get(b.groupKey ?? b.id)!);
    cards = groupCards(products.map((p) => (p.groupKey ? p : { ...p, groupKey: p.id })));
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

type GroupFilter = {
  category: string[];
  typology: string[];
  brand: string[];
  material: string[];
  display: string[];
  availability: string[];
  min?: number;
  max?: number;
  saleOnly: boolean;
};

/** the sort as an aggregate over a group's matching rows (the first row in list order represents the group) */
const GROUP_ORDER: Record<string, Prisma.Sql> = {
  relevance: Prisma.sql`MAX(p."updatedAt") DESC`,
  newest: Prisma.sql`MAX(p."createdAt") DESC`,
  "price-asc": Prisma.sql`MIN(p."priceCents") ASC`,
  "price-desc": Prisma.sql`MAX(p."priceCents") DESC`,
  name: Prisma.sql`MIN(p.name) ASC`,
};

/** The group keys of one catalogue page and the number of groups, computed by the database. */
async function pageOfGroups(f: GroupFilter, sort: string, page: number, perPage: number): Promise<{ keys: string[]; total: number }> {
  const cond: Prisma.Sql[] = [Prisma.sql`p.published = true`];
  if (f.saleOnly) cond.push(Prisma.sql`p."salePriceCents" IS NOT NULL`);
  if (f.category.length) cond.push(Prisma.sql`p."categoryId" IN (SELECT id FROM "Category" WHERE slug IN (${Prisma.join(f.category)}))`);
  if (f.typology.length) cond.push(Prisma.sql`p.typology IN (${Prisma.join(f.typology)})`);
  if (f.brand.length) cond.push(Prisma.sql`p.brand IN (${Prisma.join(f.brand)})`);
  if (f.material.length) cond.push(Prisma.sql`p.material IN (${Prisma.join(f.material)})`);
  if (f.display.length === 1) cond.push(Prisma.sql`p."inShowroom" = ${f.display[0] === "In showroom"}`);
  if (f.availability.includes("In stock")) cond.push(Prisma.sql`p."inStock" = true`);
  if (f.min) cond.push(Prisma.sql`p."priceCents" >= ${f.min * 100}`);
  if (f.max) cond.push(Prisma.sql`p."priceCents" <= ${f.max * 100}`);
  const whereSql = Prisma.join(cond, " AND ");
  const [rows, [{ n }]] = await Promise.all([
    db.$queryRaw<{ k: string }[]>`
      SELECT COALESCE(p."groupKey", p.id) AS k FROM "Product" p WHERE ${whereSql}
      GROUP BY 1 ORDER BY ${GROUP_ORDER[sort] ?? GROUP_ORDER.relevance}, 1
      LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`,
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(DISTINCT COALESCE(p."groupKey", p.id))::int AS n FROM "Product" p WHERE ${whereSql}`,
  ]);
  return { keys: rows.map((r) => r.k), total: n };
}

/**
 * Filter lists (typologies, brands, materials, categories): they scan the whole catalogue, so they are cached
 * for five minutes per category / outlet scope instead of being read on every page view.
 */
const filterOptions = unstable_cache(
  async (category: string[], saleOnly: boolean) => {
    const scope: Prisma.ProductWhereInput = {
      published: true,
      ...(saleOnly ? { salePriceCents: { not: null } } : {}),
      ...(category.length ? { category: { slug: { in: category } } } : {}),
    };
    const [categories, typologies, brands, materials, stocked] = await Promise.all([
      db.category.findMany({ orderBy: { sort: "asc" }, where: { products: { some: { published: true } } }, select: { slug: true, name: true } }),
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
    return {
      categories,
      typologies: typologies.map((t) => t.typology!).filter(Boolean),
      brands: brands.map((b) => b.brand!).filter(Boolean),
      materialOptions,
      stocked,
    };
  },
  ["catalogue-filter-options"],
  { revalidate: 300, tags: ["catalogue"] }
);
