import { db, tryDb } from "@/lib/db";
import { fillDescriptions } from "@/lib/product-text";
import { shopPrice } from "@/lib/slug";
import { SAMPLE_PRODUCTS, toCard } from "@/lib/products";
import { NO_PHOTO_IMAGE, PLACEHOLDER_IMAGE, PRODUCT_PLACEHOLDER_IMAGE } from "@/lib/placeholder";
import { SAMPLE_CATALOGUE, sampleToCard, type SampleProduct } from "@/data/sample-catalogue";
import type { ProductCardData } from "@/components/catalogue/ProductCard";
import { attrsOf, deriveVariant, sortAxes } from "@/lib/variants";
import { swatchesFor, type SwatchGroup } from "@/lib/swatches";
import { colourChip, COLOUR_AXES } from "@/lib/colour-chip";

/** value for an option a variant does not have (translated like any option value) */
const STANDARD_OPTION = "Standard";

/** a priced extra the buyer can tick (cushion, cover, feet, surcharge…); price is "" when it is a percentage / on request */
export type ProductOptionView = { section: string; label: string; price: string; priceCents: number | null; note: string };

export type ProductVariant = {
  /** product id of this variant (each variant is its own SKU-level product) */
  id: string;
  slug: string;
  sku: string | null;
  label: string;
  image: string | null;
  images: (string | null)[];
  price: string;
  oldPrice?: string;
  priceCents: number;
  attrs: Record<string, string>;
  description: string;
  details: ProductDetail[];
  /** the description / photos are the page's own (`ProductView.description` / `images`): sent once, not once per variant */
  sameDescription?: boolean;
  sameImages?: boolean;
  /** extras that only this variant offers (the rest are `ProductView.options`) */
  ownOptions?: ProductOptionView[];
  material: string;
  /** available from stock; quantity when known */
  inStock?: boolean;
  stockQty?: number | null;
};
export type ProductDetail = { title: string; body: string; swatches?: SwatchGroup[] };

/** Everything the product page (Figma 4217:46868) renders, from the database or the sample catalogue. */
export type ProductView = {
  id: string;
  name: string;
  brand: string;
  category?: { slug: string; name: string };
  typology?: string;
  price: string;
  oldPrice?: string;
  description: string;
  /** gallery, first image is the product cut-out on a light surface */
  images: (string | null)[];
  /** extras every variant of the design offers */
  options: ProductOptionView[];
  colorLabel: string;
  /** this product and its siblings (same group); the product itself is always included */
  variants: ProductVariant[];
  /** selector rows, in display order, with the distinct values of each axis */
  /** `colours`: a CSS background per value (same order) for colour / finish options, null where none */
  /** `standard`: index of the "Standard" value given to variants that lack this option */
  axes: { key: string; values: string[]; colours?: (string | null)[]; standard?: number }[];
  materials: string[];
  details: ProductDetail[];
  /** colour / material choices of the brand (frame colour, fabric…), each limited to the variants that offer it */
  choices?: SwatchGroup[];
  related: ProductCardData[];
  /** accessories / spare parts of this design (required ones: needed to install or power it) and, on an accessory's
   *  own page, the designs it fits; each is a separate card the buyer can also order on its own */
  accessories?: { required: ProductCardData[]; optional: ProductCardData[]; fits: ProductCardData[] };
};

/** One card per design (group key), in the given order: the design's representative product, "from" its lowest price. */
async function designCards(keys: string[]): Promise<ProductCardData[]> {
  if (!keys.length) return [];
  const stats = await db.productGroupStat.findMany({
    where: { groupKey: { in: keys } },
    select: { groupKey: true, repRelevance: true, n: true, minEff: true, maxEff: true },
  });
  if (!stats.length) return [];
  const reps = await db.product.findMany({
    where: { id: { in: stats.map((s) => s.repRelevance) }, published: true },
    include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
  });
  const byKey = new Map(stats.map((s) => [s.groupKey, s]));
  return keys.flatMap((k) => {
    const s = byKey.get(k);
    const rep = s && reps.find((r) => r.id === s.repRelevance);
    if (!s || !rep) return [];
    return [{ ...toCard(rep), options: s.n > 1 ? s.n : undefined, fromPrice: s.minEff !== s.maxEff, price: shopPrice(s.minEff, rep.currency), salePrice: null, discount: null }];
  });
}

/** Accessories linked to a design (ProductAccessory) and the designs an accessory fits; empty when the table is missing. */
async function accessoriesOf(groupKey: string): Promise<ProductView["accessories"]> {
  try {
    const [own, fits] = await Promise.all([
      db.productAccessory.findMany({ where: { groupKey }, orderBy: [{ required: "desc" }, { sort: "asc" }] }),
      db.productAccessory.findMany({ where: { accessoryKey: groupKey }, orderBy: { sort: "asc" }, take: 24 }),
    ]);
    if (!own.length && !fits.length) return undefined;
    const [required, optional, fitCards] = await Promise.all([
      designCards(own.filter((a) => a.required).map((a) => a.accessoryKey)),
      designCards(own.filter((a) => !a.required).map((a) => a.accessoryKey)),
      designCards(fits.map((a) => a.groupKey)),
    ]);
    return { required, optional, fits: fitCards };
  } catch (e) {
    console.error("accessories unavailable:", e instanceof Error ? e.message : e);
    return undefined;
  }
}

export const DESCRIPTION =
  "A hand-blown glass pendant with a softly diffused silhouette, designed to anchor a dining or reception area without overwhelming it. Suited to both residential and hospitality specification.";

/** demo products (no database row) have no accordion rows: no placeholder text on the site */
const DETAILS: ProductDetail[] = [];

const uniq = (xs: string[]) => Array.from(new Set(xs)).filter(Boolean);

const sampleVariant = (id: string, label: string, price: string, description: string, material: string): ProductVariant => ({
  id,
  slug: id,
  sku: null,
  label,
  image: PRODUCT_PLACEHOLDER_IMAGE,
  images: defaultImages(),
  price,
  priceCents: 0,
  attrs: { Colour: label },
  description,
  details: DETAILS,
  material,
});
const defaultVariants = (id: string, price: string, description: string, material: string): ProductVariant[] =>
  ["Red", "Ochre", "Green", "Black"].map((label) => sampleVariant(`${id}-${label.toLowerCase()}`, label, price, description, material));
const defaultAxes = () => [{ key: "Colour", values: ["Red", "Ochre", "Green", "Black"] }];

/**
 * Product text as the import writes it: a description, then "Specification: …" and
 * "Colour: / Dimensions: / Weight:" lines. Those become accordion rows instead of one blob.
 */
export function splitDescription(raw: string, material: string): { description: string; details: ProductDetail[] } {
  const text = raw.replace(/<[^>]+>/g, "").trim();
  const lines = text.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean);
  const rows: ProductDetail[] = [];
  const body: string[] = [];
  for (const l of lines) {
    const m = l.match(/^(Specification|Dimensions|Colour|Color|Weight|Materials?|Finish|Light source|Lamping)\s*:\s*(.+)$/i);
    if (m) rows.push({ title: m[1].replace(/^Color$/i, "Colour").replace(/^Material$/i, "Materials"), body: m[2].trim() });
    else body.push(l);
  }
  if (material && !rows.some((r) => /^Materials?/i.test(r.title))) rows.push({ title: "Materials & finish", body: material });
  return { description: body.join("\n\n"), details: rows };
}

const defaultImages = () => [PRODUCT_PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE, PLACEHOLDER_IMAGE];

const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

function fromSample(p: SampleProduct): ProductView {
  const onSale = p.salePriceCents != null && p.salePriceCents < p.priceCents;
  const related = SAMPLE_CATALOGUE.filter((o) => o.id !== p.id && o.category.slug === p.category.slug).map(sampleToCard);
  return {
    id: p.id,
    name: p.name,
    brand: p.brand.toUpperCase(),
    category: p.category,
    typology: p.typology,
    price: onSale ? eur(p.salePriceCents!) : `From ${eur(p.priceCents)}`,
    oldPrice: onSale ? eur(p.priceCents) : undefined,
    description: DESCRIPTION,
    images: defaultImages(),
    options: [],
    colorLabel: "Red",
    variants: defaultVariants(p.id, onSale ? eur(p.salePriceCents!) : `From ${eur(p.priceCents)}`, DESCRIPTION, p.material),
    axes: defaultAxes(),
    materials: uniq([p.material, "Brass", "Oak", "Glass"]).slice(0, 4),
    details: DETAILS,
    related: related.length ? related : SAMPLE_CATALOGUE.filter((o) => o.id !== p.id).slice(0, 6).map(sampleToCard),
  };
}

/** Header search / home slider mock cards ("sample-N") map onto the sample catalogue by name. */
function fromSampleCard(card: ProductCardData): ProductView {
  const match = SAMPLE_CATALOGUE.find((p) => p.name.toLowerCase() === card.name.toLowerCase());
  if (match) return { ...fromSample(match), id: card.id };
  return {
    id: card.id,
    name: card.name,
    brand: "MARSET",
    typology: card.category,
    price: card.salePrice ?? `From ${card.price}`,
    oldPrice: card.salePrice ? card.price : undefined,
    description: DESCRIPTION,
    images: defaultImages(),
    options: [],
    colorLabel: "Red",
    variants: defaultVariants(card.id, card.salePrice ?? `From ${card.price}`, DESCRIPTION, "Metal"),
    axes: defaultAxes(),
    materials: ["Metal", "Brass", "Oak", "Glass"],
    details: DETAILS,
    related: SAMPLE_CATALOGUE.slice(6, 12).map(sampleToCard),
  };
}

export async function loadProduct(slug: string): Promise<ProductView | null> {
  const find = () =>
    db.product.findFirst({
      where: { slug, published: true },
      include: { images: { orderBy: { sort: "asc" } }, category: true },
    });
  // undefined = the database did not answer (null = no such product): retry once, then fail loudly so the
  // visitor gets the "try again" page instead of a false "not found"
  let product = await tryDb("loadProduct", find);
  if (product === undefined && !SAMPLE_CATALOGUE.some((p) => p.id === slug) && !SAMPLE_PRODUCTS.some((p) => p.id === slug)) {
    product = await find();
  }
  if (product) {
    try {
      const price = (c: number) => shopPrice(c, product.currency);
      // the group: this product plus every published sibling with the same key (derived on the fly for older rows)
      const groupKey = product.groupKey ?? deriveVariant(product).groupKey;
      // siblings by stored key, plus older rows (no key yet) whose derived key matches: same brand and typology narrows them down
      const candidates = await db.product.findMany({
        where: {
          published: true,
          OR: [{ groupKey }, { id: product.id }, { groupKey: null, brand: product.brand, typology: product.typology }],
        },
        orderBy: [{ createdAt: "asc" }],
      });
      await fillDescriptions(candidates);
      // photos: the shared set of the group once, and the own rows of the variants that have them (not a copy per variant)
      const photoRows = await db.productPhoto.findMany({
        where: { OR: [{ groupKey }, { productId: { in: candidates.map((c) => c.id) } }] },
        orderBy: { sort: "asc" },
      });
      const optRows = await db.productOption.findMany({
        where: { OR: [{ groupKey }, { productId: { in: candidates.map((c) => c.id) } }] },
        orderBy: [{ sort: "asc" }],
      });
      const optView = (r: (typeof optRows)[number]): ProductOptionView => ({
        section: r.section,
        label: r.label,
        priceCents: r.priceCents,
        price: r.priceCents != null ? (r.priceCents < 0 ? `−${shopPrice(-r.priceCents, product.currency)}` : `+${shopPrice(r.priceCents, product.currency)}`) : "",
        note: r.note,
      });
      const groupOptions = optRows.filter((r) => r.groupKey === groupKey).map(optView);
      const sharedPhotos = photoRows.filter((r) => r.groupKey === groupKey);
      // the model's common photos (rooms, all colours together, details) follow a variant's own photos; a shared photo of
      // one colour only does not, so the black lamp is not shown after the red one
      const commonPhotos = sharedPhotos.filter((r) => !r.variantOnly);
      const ownPhotos = new Map<string, typeof photoRows>();
      for (const r of photoRows) if (r.productId) ownPhotos.set(r.productId, [...(ownPhotos.get(r.productId) ?? []), r]);
      const imagesOf = (id: string) => {
        const own = ownPhotos.get(id);
        if (!own) return sharedPhotos;
        const seen = new Set(own.map((r) => r.url));
        return [...own, ...commonPhotos.filter((r) => !seen.has(r.url))];
      };
      const withImages = candidates.map((c) => ({
        ...c,
        images: imagesOf(c.id).map((r) => ({ id: r.id, url: r.url, alt: c.name, sort: r.sort, productId: c.id })),
      }));
      const siblings = withImages.filter((c) => c.id === product.id || (c.groupKey ?? deriveVariant(c).groupKey) === groupKey);
      // a variant without a photo of its own (a colour the manufacturer did not photograph) shows the model's photos
      // in another colour instead of the placeholder; only a card without any photo shows the placeholder
      const donorImages = siblings.find((c) => c.id === product.id && c.images.length)?.images ?? siblings.find((c) => c.images.length)?.images ?? [];
      const toVariant = (v: (typeof siblings)[number]): ProductVariant => {
        const onSale = v.salePriceCents != null && v.salePriceCents < v.priceCents;
        const attrs = Object.keys(attrsOf(v.variantAttrs)).length ? attrsOf(v.variantAttrs) : deriveVariant(v).attrs;
        const split = splitDescription(v.description ?? "", v.material ?? "");
        const imgs = (v.images.length ? v.images : donorImages).map((i) => i.url);
        return {
          id: v.id,
          slug: v.slug,
          sku: v.sku,
          label: v.variantLabel || Object.values(attrs).join(", ") || v.name,
          image: imgs[0] ?? null,
          images: imgs.length ? imgs : [NO_PHOTO_IMAGE],
          price: onSale ? price(v.salePriceCents!) : price(v.priceCents),
          oldPrice: onSale ? price(v.priceCents) : undefined,
          priceCents: onSale ? v.salePriceCents! : v.priceCents,
          attrs,
          description: split.description,
          details: split.details,
          material: v.material ?? "",
          inStock: v.inStock,
          stockQty: v.stockQty,
          ownOptions: optRows.some((r) => r.productId === v.id) ? optRows.filter((r) => r.productId === v.id).map(optView) : undefined,
        };
      };
      const variants = siblings.map(toVariant);
      const current = variants.find((v) => v.id === product.id) ?? variants[0];
      const axisKeys = sortAxes(Array.from(new Set(variants.flatMap((v) => Object.keys(v.attrs)))));
      // a variant without one of the card's options (a cushion in a sofa card, a version without cable outlet) gets
      // "Standard" there, so every combination can be reached from the selectors; it is always the last value
      const filled = new Set<string>();
      if (variants.length > 1)
        for (const v of variants)
          for (const k of axisKeys)
            if (!v.attrs[k]) {
              v.attrs = { ...v.attrs, [k]: STANDARD_OPTION };
              filled.add(k);
            }
      const axes = axisKeys
        // grade-like axes (fabric category A–F) read best in order; the rest keep the catalogue order
        .map((key) => {
          const values = Array.from(new Set(variants.map((v) => v.attrs[key]).filter(Boolean)));
          if (key === "Fabric category") values.sort((a, b) => a.localeCompare(b));
          // plain lengths (profile systems: 51, 101, 201, 301) from shortest; SKU order would put 51 last
          // also diameters "Ø 30 cm", "Ø 100 cm" (catalogue order is often 100, 30, 50)
          const sizeNum = (v: string) => v.match(/^(?:\d+x)?(?:Ø ?)?(\d+(?:\.\d+)?)(?: ?(?:cm|mm))?$/)?.[1];
          if (key === "Size" && values.every((v) => sizeNum(v))) values.sort((a, b) => Number(sizeNum(a)) - Number(sizeNum(b)));
          // upholstery price grades: customer's fabric, the fabric categories from cheapest, then leather A–D
          if (key === "Covering") {
            const rank = (v: string) => {
              const leather = /^Leather/i.test(v) ? 100 : 0;
              const group = v.match(/price group (\d+)/i);
              if (group) return leather + 1 + Number(group[1]); // Linteloo: price groups 1–9 (fabric), 11–15 (leather)
              if (/COM/.test(v)) return leather;
              const i = ["Basic", "Media/Extra", "Star", "Top", "Special", "Vip"].findIndex((g) => v.includes(g));
              return leather ? leather + v.charCodeAt(v.length - 1) : i < 0 ? 50 : i + 1;
            };
            values.sort((a, b) => rank(a) - rank(b));
          }
          if (filled.has(key)) values.push(...values.splice(values.indexOf(STANDARD_OPTION), 1));
          // colour dots for colour / finish options (computed on the English text, kept index-aligned through translation)
          const colours = COLOUR_AXES.test(key) ? values.map((v) => (v === STANDARD_OPTION ? null : colourChip(v))) : [];
          return {
            key,
            values,
            ...(colours.some(Boolean) ? { colours } : {}),
            ...(filled.has(key) ? { standard: values.length - 1 } : {}),
          } as { key: string; values: string[]; colours?: (string | null)[]; standard?: number };
        })
        .filter((a) => a.values.length > 1 || variants.length === 1);
      // related designs: the most recently updated groups of the same category (from the per-group summary; the products themselves if it is missing)
      let related = await (product.categoryId
        ? db.$queryRaw<{ rep: string }[]>`
            SELECT "repRelevance" AS rep FROM "ProductGroupStat" WHERE "categoryId" = ${product.categoryId} AND "groupKey" <> ${groupKey}
              AND (COALESCE(typology, '') <> 'Accessories' OR ${product.typology === "Accessories"})
            ORDER BY "maxUpdated" DESC LIMIT 6`
            .then((rows) => (rows.length ? db.product.findMany({ where: { id: { in: rows.map((r) => r.rep) } }, include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } } }).then((ps) => rows.map((r) => ps.find((x) => x.id === r.rep)!).filter(Boolean)) : []))
            .catch(() => null)
        : Promise.resolve([]));
      if (related === null)
        related = await db.product.findMany({
          where: { published: true, id: { notIn: siblings.map((s) => s.id) }, ...(product.categoryId ? { categoryId: product.categoryId } : {}) },
          orderBy: { updatedAt: "desc" },
          take: 12,
          include: { category: true, images: { orderBy: { sort: "asc" }, take: 2 } },
        });
      // one related card per group
      const seen = new Set<string>();
      const relatedCards = related.filter((r) => { const k = r.groupKey ?? r.id; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
      const onSale = product.salePriceCents != null && product.salePriceCents < product.priceCents;
      // brand colour / material card (powder coats, woods, leathers…) for this product
      const allSwatches = await swatchesFor(product.brand, groupKey, variants.map((v) => v.sku ?? "")).catch(() => []);
      const swatches = allSwatches.filter((g) => !g.choose && !g.dots);
      const choices = allSwatches.filter((g) => g.choose && !g.dots);
      // official swatch images on the option buttons: a value starting with a swatch code ("VA anthracite coated",
      // "IG 81 anthracite", "Compact laminate: 15 dove grey") shows that swatch; longest code first
      const coded = allSwatches
        .filter((g) => g.dots)
        .flatMap((g) => g.items)
        .filter((i) => i.code && i.image)
        .sort((a, b) => b.code!.length - a.code!.length);
      if (coded.length)
        for (const axis of axes) {
          if (!COLOUR_AXES.test(axis.key)) continue;
          const pics = axis.values.map((v) => {
            const hit = coded.find((i) => v === i.code || v.startsWith(`${i.code} `) || v.includes(`: ${i.code} `));
            return hit ? `url("${hit.image}") center / cover` : null;
          });
          if (pics.some(Boolean)) axis.colours = axis.values.map((_, k) => pics[k] ?? axis.colours?.[k] ?? null);
        }
      // a design with hundreds of variants shares one description and one set of photos: send them once
      for (const v of variants) {
        if (v === current) continue;
        if (current.description && v.description === current.description) {
          v.description = "";
          v.sameDescription = true;
        }
        if (v.images.length && JSON.stringify(v.images) === JSON.stringify(current.images)) {
          v.images = [];
          v.sameImages = true;
        }
      }
      const minPrice = Math.min(...variants.map((v) => v.priceCents));
      const samePrice = variants.every((v) => v.priceCents === minPrice);
      return {
        id: product.id,
        name: deriveVariant(product).baseName || product.name,
        brand: (product.brand ?? "Simetria").toUpperCase(),
        category: product.category ? { slug: product.category.slug, name: product.category.name } : undefined,
        typology: product.typology ?? undefined,
        price: onSale ? price(product.salePriceCents!) : samePrice ? price(product.priceCents) : `From ${price(minPrice)}`,
        oldPrice: onSale ? price(product.priceCents) : undefined,
        description: current.description,
        images: current.images,
        options: groupOptions,
        colorLabel: current.attrs.Colour ?? current.label,
        variants,
        axes,
        materials: uniq([product.material ?? ""]),
        details: [...current.details, ...(swatches.length ? [{ title: "Colours & materials", body: "", swatches }] : [])],
        choices,
        related: relatedCards.length ? relatedCards.map(toCard) : SAMPLE_CATALOGUE.slice(0, 6).map(sampleToCard),
        accessories: await accessoriesOf(groupKey),
      };
    } catch (e) {
      console.error("loadProduct: database unavailable", e);
      throw e;
    }
  }
  const sample = SAMPLE_CATALOGUE.find((p) => p.id === slug);
  if (sample) return fromSample(sample);
  const card = SAMPLE_PRODUCTS.find((p) => p.id === slug);
  return card ? fromSampleCard(card) : null;
}
