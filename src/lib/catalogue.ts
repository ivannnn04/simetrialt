import { Prisma } from "@prisma/client";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { toCard, type ProductWithRelations } from "@/lib/products";
import { formatPrice, shopPrice } from "@/lib/slug";
import { deriveVariant } from "@/lib/variants";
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
  const collection = list(sp.collection).filter((c) => c === "Best sellers" || c === "Design icons");
  const features = list(sp.features);
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 80);
  const min = Number(sp.min) || undefined;
  const max = Number(sp.max) || undefined;
  const sort = typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "relevance";
  const page = Math.max(1, Number(sp.page) || 1);

  const hasProducts = (await countPublished()) > 0;

  let groups: FilterGroup[] = [];
  let cards: ProductCardData[] = [];
  let total = 0;
  let activeCategory: string | undefined;

  if (hasProducts) {
    // One card per variant group. The groups are formed, sorted and paged by the database (GROUP BY), so a page
    // reads only its own groups however large the catalogue grows; the filter lists are cached for a few minutes.
    const [paged, options] = await Promise.all([
      pageOfGroups({ category, typology, brand, material, display, availability, collection, q, min, max, saleOnly: !!opts.saleOnly }, sort, page, perPage),
      filterOptions(category, !!opts.saleOnly),
    ]);
    const { categories, typologies, brands, materialOptions, stocked, collections } = options;
    groups = [
      { key: "collection", label: "Collections", options: collections },
      { key: "typology", label: "Typology", options: typologies },
      { key: "brand", label: "Brands", options: brands },
      { key: "availability", label: "Availability", options: stocked ? ["In stock"] : [] },
      { key: "display", label: "On display", options: ["In showroom", "Online only"] },
      { key: "material", label: "Material", options: materialOptions },
    ].filter((g) => g.options.length > 0);
    const categoryLabel = new Map(categories.map((c) => [c.slug, c.name]));
    activeCategory = category.length === 1 ? categoryLabel.get(category[0]) : undefined;
    total = paged.total;
    // only the first member of each group is read (name, photos, category); the options count, the lowest price and the
    // stock flag were computed by the database for the whole group
    const reps = paged.groups.length
      ? await db.product.findMany({
          where: { id: { in: paged.groups.map((g) => g.rep) } },
          include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
        })
      : [];
    const byId = new Map(reps.map((p) => [p.id, p]));
    // a group whose first member has no photo of its own (a colour the manufacturer did not photograph) shows the model's
    // photo from another member instead of the placeholder
    const bare = reps.filter((p) => !p.images.length && p.groupKey).map((p) => p.groupKey as string);
    if (bare.length) {
      const rows = await db.$queryRaw<{ gk: string; url: string }[]>`
        SELECT DISTINCT ON (p."groupKey") p."groupKey" AS gk, f.url AS url
        FROM "ProductPhoto" f JOIN "Product" p ON p.id = f."productId"
        WHERE p."groupKey" = ANY(${bare}::text[]) AND p.published = true
        ORDER BY p."groupKey", f.sort`;
      const donor = new Map(rows.map((r) => [r.gk, r.url]));
      for (const p of reps) {
        const url = p.groupKey ? donor.get(p.groupKey) : undefined;
        if (url) p.images = [{ id: `${p.id}-donor`, url, alt: p.name, sort: 0, productId: p.id }];
      }
    }
    cards = paged.groups.flatMap((g) => {
      const first = byId.get(g.rep);
      if (!first) return [];
      const card = toCard((first.groupKey ? first : { ...first, groupKey: first.id }) as ProductWithRelations);
      if (g.n === 1) return [card];
      const onSale = g.cheapSale != null && g.cheapSale < g.cheapPrice;
      return [{
        ...card,
        name: deriveVariant(first).baseName || first.name,
        options: g.n,
        inStock: g.anyStock,
        fromPrice: g.minEff !== g.maxEff,
        price: shopPrice(g.cheapPrice, first.currency),
        salePrice: onSale ? formatPrice(g.cheapSale!, first.currency) : null,
        discount: onSale && g.cheapPrice > 0 ? Math.round((1 - g.cheapSale! / g.cheapPrice) * 100) : null,
      }];
    });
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
  /** "Best sellers" (most added to albums / quoted) and / or "Design icons" (flagged by an editor) */
  collection: string[];
  /** free-text search in the filter panel: name, brand, typology or an exact article code */
  q: string;
  min?: number;
  max?: number;
  saleOnly: boolean;
};

/** The search box of the filter panel as conditions on a group-key / name / brand / typology expression. */
function searchCond(f: { q: string }, cols: { key: Prisma.Sql; name: Prisma.Sql; brand: Prisma.Sql; typology: Prisma.Sql }): Prisma.Sql | null {
  if (!f.q) return null;
  const like = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return Prisma.sql`(${cols.name} ILIKE ${like} OR ${cols.brand} ILIKE ${like} OR ${cols.typology} ILIKE ${like}
    OR ${cols.key} IN (SELECT COALESCE(x."groupKey", x.id) FROM "Product" x WHERE x.sku = ${f.q}))`;
}

/** Groups most often put into albums or quotes (the "Best sellers" list: the top 24 with at least one). */
const BEST_SELLER_KEYS = Prisma.sql`SELECT b.k FROM (
  SELECT COALESCE(p."groupKey", p.id) AS k, COUNT(*) AS c
  FROM (SELECT "productId" FROM "CollectionItem" UNION ALL SELECT "productId" FROM "QuoteItem" WHERE "productId" IS NOT NULL) x
  JOIN "Product" p ON p.id = x."productId" GROUP BY 1 ORDER BY c DESC LIMIT 24) b`;

/** The "Collections" filter as a condition on a group-key expression (OR when both are chosen); null when none is chosen. */
function collectionCond(col: Prisma.Sql, chosen: string[]): Prisma.Sql | null {
  const parts: Prisma.Sql[] = [];
  if (chosen.includes("Design icons")) parts.push(Prisma.sql`${col} IN (SELECT "groupKey" FROM "GroupFlag" WHERE "designIcon")`);
  if (chosen.includes("Best sellers")) parts.push(Prisma.sql`${col} IN (${BEST_SELLER_KEYS})`);
  return parts.length ? Prisma.sql`(${Prisma.join(parts, " OR ")})` : null;
}

/** the sort as an aggregate over a group's matching rows (the first row in list order represents the group) */
const GROUP_ORDER: Record<string, Prisma.Sql> = {
  relevance: Prisma.sql`MAX(p."updatedAt") DESC`,
  newest: Prisma.sql`MAX(p."createdAt") DESC`,
  "price-asc": Prisma.sql`MIN(p."priceCents") ASC`,
  "price-desc": Prisma.sql`MAX(p."priceCents") DESC`,
  name: Prisma.sql`MIN(p.name) ASC`,
};

/** the order of the members of a group: the first one represents the group (as in the list order of the sort) */
const REP_ORDER: Record<string, Prisma.Sql> = {
  relevance: Prisma.sql`p."updatedAt" DESC`,
  newest: Prisma.sql`p."createdAt" DESC`,
  "price-asc": Prisma.sql`p."priceCents" ASC`,
  "price-desc": Prisma.sql`p."priceCents" DESC`,
  name: Prisma.sql`p.name ASC`,
};
const EFFECTIVE = Prisma.sql`(CASE WHEN p."salePriceCents" IS NOT NULL AND p."salePriceCents" < p."priceCents" THEN p."salePriceCents" ELSE p."priceCents" END)`;

type PagedGroup = { k: string; rep: string; n: number; minEff: number; maxEff: number; cheapPrice: number; cheapSale: number | null; anyStock: boolean };

const STAT_ORDER: Record<string, { order: Prisma.Sql; rep: Prisma.Sql }> = {
  relevance: { order: Prisma.sql`s."maxUpdated" DESC`, rep: Prisma.sql`s."repRelevance"` },
  newest: { order: Prisma.sql`s."maxCreated" DESC`, rep: Prisma.sql`s."repNewest"` },
  "price-asc": { order: Prisma.sql`s."minPrice" ASC`, rep: Prisma.sql`s."repPriceAsc"` },
  "price-desc": { order: Prisma.sql`s."maxPrice" DESC`, rep: Prisma.sql`s."repPriceDesc"` },
  name: { order: Prisma.sql`s."minName" ASC`, rep: Prisma.sql`s."repName"` },
};

/** the filters the summary table can answer exactly (brand, typology and category are the same for a whole group) */
const statCovers = (f: GroupFilter) => !f.saleOnly && !f.material.length && f.display.length !== 1 && !f.availability.length && !f.min && !f.max;

/**
 * One catalogue page: for each group its representative product, how many options it has, its lowest price and whether
 * any option is in stock - all computed by the database, so a page reads 8 products however many variants the groups have.
 * Cached for two minutes per filter / sort / page (tag "catalogue").
 */
const pageOfGroups = unstable_cache(
  async (f: GroupFilter, sort: string, page: number, perPage: number): Promise<{ groups: PagedGroup[]; total: number }> => {
    if (statCovers(f)) {
      try {
      // from the per-group summary table (kept up to date by the database): a few thousand rows, not the whole catalogue
      const sc: Prisma.Sql[] = [Prisma.sql`TRUE`];
      if (f.category.length) sc.push(Prisma.sql`s."categoryId" IN (SELECT id FROM "Category" WHERE slug IN (${Prisma.join(f.category)}))`);
      if (f.typology.length) sc.push(Prisma.sql`s.typology IN (${Prisma.join(f.typology)})`);
      // accessories / spare parts are listed only under their own menu item (typology filter) or a text search
      else if (!f.q && !f.collection.length) sc.push(Prisma.sql`COALESCE(s.typology, '') <> 'Accessories'`);
      if (f.brand.length) sc.push(Prisma.sql`s.brand IN (${Prisma.join(f.brand)})`);
      const cc = collectionCond(Prisma.sql`s."groupKey"`, f.collection);
      if (cc) sc.push(cc);
      const qc = searchCond(f, { key: Prisma.sql`s."groupKey"`, name: Prisma.sql`s."minName"`, brand: Prisma.sql`COALESCE(s.brand, '')`, typology: Prisma.sql`COALESCE(s.typology, '')` });
      if (qc) sc.push(qc);
      const w = Prisma.join(sc, " AND ");
      const o = STAT_ORDER[sort] ?? STAT_ORDER.relevance;
      const [rows, [{ n }]] = await Promise.all([
        db.$queryRaw<PagedGroup[]>`
          SELECT s."groupKey" AS k, ${o.rep} AS rep, s.n, s."minEff", s."maxEff", s."cheapPrice", s."cheapSale", s."anyStock"
          FROM "ProductGroupStat" s WHERE ${w}
          ORDER BY ${o.order}, s."groupKey" LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`,
        db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "ProductGroupStat" s WHERE ${w}`,
      ]);
      return { groups: rows, total: n };
      } catch (e) {
        console.error("ProductGroupStat is not available, using the products directly:", e instanceof Error ? e.message : e);
      }
    }
    const cond: Prisma.Sql[] = [Prisma.sql`p.published = true`];
    if (f.saleOnly) cond.push(Prisma.sql`p."salePriceCents" IS NOT NULL`);
    if (f.category.length) cond.push(Prisma.sql`p."categoryId" IN (SELECT id FROM "Category" WHERE slug IN (${Prisma.join(f.category)}))`);
    if (f.typology.length) cond.push(Prisma.sql`p.typology IN (${Prisma.join(f.typology)})`);
    else if (!f.q && !f.collection.length) cond.push(Prisma.sql`COALESCE(p.typology, '') <> 'Accessories'`);
    if (f.brand.length) cond.push(Prisma.sql`p.brand IN (${Prisma.join(f.brand)})`);
    if (f.material.length) cond.push(Prisma.sql`p.material IN (${Prisma.join(f.material)})`);
    if (f.display.length === 1) cond.push(Prisma.sql`p."inShowroom" = ${f.display[0] === "In showroom"}`);
    if (f.availability.includes("In stock")) cond.push(Prisma.sql`p."inStock" = true`);
    const ccp = collectionCond(Prisma.sql`COALESCE(p."groupKey", p.id)`, f.collection);
    if (ccp) cond.push(ccp);
    const qcp = searchCond(f, { key: Prisma.sql`COALESCE(p."groupKey", p.id)`, name: Prisma.sql`p.name`, brand: Prisma.sql`COALESCE(p.brand, '')`, typology: Prisma.sql`COALESCE(p.typology, '')` });
    if (qcp) cond.push(qcp);
    if (f.min) cond.push(Prisma.sql`p."priceCents" >= ${f.min * 100}`);
    if (f.max) cond.push(Prisma.sql`p."priceCents" <= ${f.max * 100}`);
    const whereSql = Prisma.join(cond, " AND ");
    const [rows, [{ n }]] = await Promise.all([
      db.$queryRaw<PagedGroup[]>`
        SELECT COALESCE(p."groupKey", p.id) AS k,
               (ARRAY_AGG(p.id ORDER BY ${REP_ORDER[sort] ?? REP_ORDER.relevance}, p.id))[1] AS rep,
               COUNT(*)::int AS n,
               MIN(${EFFECTIVE})::int AS "minEff",
               MAX(${EFFECTIVE})::int AS "maxEff",
               (ARRAY_AGG(p."priceCents" ORDER BY ${EFFECTIVE}, p.id))[1]::int AS "cheapPrice",
               (ARRAY_AGG(p."salePriceCents" ORDER BY ${EFFECTIVE}, p.id))[1]::int AS "cheapSale",
               BOOL_OR(p."inStock") AS "anyStock"
        FROM "Product" p WHERE ${whereSql}
        GROUP BY 1 ORDER BY ${GROUP_ORDER[sort] ?? GROUP_ORDER.relevance}, 1
        LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`,
      db.$queryRaw<{ n: number }[]>`SELECT COUNT(DISTINCT COALESCE(p."groupKey", p.id))::int AS n FROM "Product" p WHERE ${whereSql}`,
    ]);
    return { groups: rows, total: n };
  },
  ["catalogue-page"],
  { revalidate: 120, tags: ["catalogue"] }
);

/**
 * Filter lists (typologies, brands, materials, categories): they scan the whole catalogue, so they are cached
 * for five minutes per category / outlet scope instead of being read on every page view.
 */
const filterOptions = unstable_cache(
  async (category: string[], saleOnly: boolean) => {
    try {
      return await buildFilterOptions(category, saleOnly, !saleOnly);
    } catch (e) {
      if (saleOnly) throw e;
      console.error("ProductGroupStat is not available, using the products directly:", e instanceof Error ? e.message : e);
      return buildFilterOptions(category, saleOnly, false);
    }
  },
  ["catalogue-filter-options"],
  { revalidate: 300, tags: ["catalogue"] }
);

async function buildFilterOptions(category: string[], saleOnly: boolean, fromStat: boolean) {
  {
    const scope: Prisma.ProductWhereInput = {
      published: true,
      ...(saleOnly ? { salePriceCents: { not: null } } : {}),
      ...(category.length ? { category: { slug: { in: category } } } : {}),
    };
    // The per-group summary answers the normal catalogue (typologies, brands, "in stock"); the outlet list (sale prices only)
    // is not in it and is asked of the products themselves.
    const statScope = category.length
      ? Prisma.sql`AND s."categoryId" IN (SELECT id FROM "Category" WHERE slug IN (${Prisma.join(category)}))`
      : Prisma.empty;
    const [categories, typologies, brands, materials, stocked] = await Promise.all([
      db.category.findMany({ orderBy: { sort: "asc" }, where: { products: { some: { published: true } } }, select: { slug: true, name: true } }),
      fromStat
        ? db.$queryRaw<{ v: string }[]>`SELECT DISTINCT s.typology AS v FROM "ProductGroupStat" s WHERE s.typology IS NOT NULL ${statScope}`
        : db.product.findMany({ where: { ...scope, typology: { not: null } }, distinct: ["typology"], select: { typology: true } }).then((r) => r.map((x) => ({ v: x.typology! }))),
      fromStat
        ? db.$queryRaw<{ v: string }[]>`SELECT DISTINCT s.brand AS v FROM "ProductGroupStat" s WHERE s.brand IS NOT NULL ${statScope}`
        : db.product.findMany({ where: { ...scope, brand: { not: null } }, distinct: ["brand"], select: { brand: true } }).then((r) => r.map((x) => ({ v: x.brand! }))),
      db.product.groupBy({ by: ["material"], where: { ...scope, material: { not: null } }, _count: { _all: true }, orderBy: { _count: { material: "desc" } } }),
      fromStat
        ? db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "ProductGroupStat" s WHERE s."anyStock" ${statScope}`.then((r) => r[0].n)
        : db.product.count({ where: { ...scope, inStock: true } }),
    ]);
    // the material filter is useful only for short, shared values ("brass", "oak"), not for whole specification lines
    const materialOptions = materials
      .map((m) => ({ value: (m.material ?? "").trim(), count: m._count._all }))
      .filter((m) => m.value && m.value.length <= 28 && !/[/;:()]/.test(m.value) && m.count >= 2)
      .slice(0, 20)
      .map((m) => m.value)
      .sort((a, b) => a.localeCompare(b));
    // "Collections" appear only when they would show something
    const [hasIcons, hasBest] = await Promise.all([
      db.$queryRaw<{ e: boolean }[]>`SELECT EXISTS (SELECT 1 FROM "GroupFlag" WHERE "designIcon") AS e`.then((r) => r[0]?.e === true).catch(() => false),
      db.$queryRaw<{ e: boolean }[]>`SELECT (EXISTS (SELECT 1 FROM "CollectionItem") OR EXISTS (SELECT 1 FROM "QuoteItem" WHERE "productId" IS NOT NULL)) AS e`.then((r) => r[0]?.e === true).catch(() => false),
    ]);
    return {
      categories,
      collections: [...(hasBest ? ["Best sellers"] : []), ...(hasIcons ? ["Design icons"] : [])],
      typologies: typologies.map((t) => t.v).filter(Boolean),
      // brands A–Z, ignoring case and accents ("Wästberg" after "Vondom", "&tradition" by its letters)
      brands: brands.map((b) => b.v).filter(Boolean).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base", ignorePunctuation: true })),
      materialOptions,
      stocked: stocked > 0,
    };
  }
}
