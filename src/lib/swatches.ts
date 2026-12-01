import { db } from "@/lib/db";
import { slugify } from "@/lib/slug";

/**
 * Colour / material swatches of a brand (powder coats, woods, laminates, leathers…), shown on the
 * product page under "Colours & materials".
 *
 * Stored in Setting:
 *   swatches:<brand-slug>          JSON { groups: StoredGroup[] }
 *   swatchimg:<brand-slug>:<n>     base64 JPEG of swatch image n (served by /api/swatches/<brand-slug>/<n>)
 * A group with `appliesTo` (product group keys) is only shown on those products; without it, on every
 * product of the brand.
 */

export type SwatchItem = { label: string; code?: string; image?: string; note?: string };
/**
 * `choose`: the buyer picks one item (shown as a selector, sent with the inquiry) instead of an info card.
 * `skus`: only these variants offer the group (e.g. frame colours only on powder-coated frames); none = every variant.
 * `dots`: the swatches only colour the product's option buttons (matched by code), no card is shown.
 */
export type SwatchGroup = { title: string; note?: string; items: SwatchItem[]; choose?: boolean; skus?: string[]; dots?: boolean };

type StoredItem = { label: string; code?: string; img?: number; note?: string };
type StoredGroup = { title: string; note?: string; appliesTo?: string[] | null; items: StoredItem[]; choose?: boolean; skus?: string[]; dots?: boolean };

export const swatchKey = (brand: string) => `swatches:${slugify(brand)}`;
export const swatchImageKey = (brandSlug: string, n: number) => `swatchimg:${brandSlug}:${n}`;

export async function swatchesFor(brand: string | null | undefined, groupKey: string, skus: string[] = []): Promise<SwatchGroup[]> {
  if (!brand) return [];
  const row = await db.setting.findUnique({ where: { key: swatchKey(brand) } });
  if (!row) return [];
  let data: { groups?: StoredGroup[]; version?: string };
  try {
    data = JSON.parse(row.value);
  } catch {
    return [];
  }
  const brandSlug = slugify(brand);
  const v = data.version ? `?v=${encodeURIComponent(data.version)}` : "";
  return (data.groups ?? [])
    .filter((g) => !g.appliesTo || g.appliesTo.includes(groupKey))
    .map((g) => ({
      title: g.title,
      note: g.note,
      choose: g.choose,
      dots: g.dots,
      // only this product's variants travel to the page
      skus: g.skus ? g.skus.filter((s) => skus.includes(s)) : undefined,
      items: g.items.map((i) => ({
        label: i.label,
        code: i.code,
        note: i.note,
        image: typeof i.img === "number" ? `/api/swatches/${brandSlug}/${i.img}${v}` : undefined,
      })),
    }))
    .filter((g) => g.items.length > 0 && (!g.skus || g.skus.length > 0));
}
