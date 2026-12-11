"use server";

import { db } from "@/lib/db";
import { fillDescriptions } from "@/lib/product-text";
import { splitDescription } from "@/lib/product-page";

export type AlbumPdfProduct = {
  id: string;
  sku: string;
  dimensions: string;
  materials: string;
  specs: { title: string; body: string }[];
  description: string;
  cutoutUrl: string | null;
  interiorUrl: string | null;
};

/**
 * What the product-sheet and presentation PDFs need beyond the album itself: the specification lines, the photo of the
 * product on a plain background and the photo of it in a room (from the automatic PhotoKind labels).
 * A product's own photos win; a product without any uses the photos of its variant group.
 */
export async function getAlbumPdfProducts(ids: string[]): Promise<AlbumPdfProduct[]> {
  const list = [...new Set(ids.map(String).filter(Boolean))].slice(0, 300);
  if (!list.length) return [];
  const products = await db.product.findMany({
    where: { id: { in: list } },
    select: { id: true, sku: true, material: true, description: true, groupKey: true },
  });
  await fillDescriptions(products);
  const photos = await db.$queryRaw<{ pid: string; url: string; kind: string | null }[]>`
    SELECT p.id AS pid, ph.url, pk.kind
    FROM "Product" p
    JOIN "ProductPhoto" ph
      ON ph."productId" = p.id
      OR (ph."groupKey" IS NOT NULL AND ph."groupKey" = p."groupKey"
          AND NOT EXISTS (SELECT 1 FROM "ProductPhoto" o WHERE o."productId" = p.id))
    LEFT JOIN "PhotoKind" pk ON pk.url = ph.url
    WHERE p.id = ANY(${list}::text[])
    ORDER BY p.id, ph.sort, ph.id`.catch(() => [] as { pid: string; url: string; kind: string | null }[]);
  const byProduct = new Map<string, { url: string; kind: string | null }[]>();
  for (const r of photos) byProduct.set(r.pid, [...(byProduct.get(r.pid) ?? []), { url: r.url, kind: r.kind }]);

  return products.map((p) => {
    const { description, details } = splitDescription(p.description ?? "", p.material ?? "");
    const row = (re: RegExp) => details.find((d) => re.test(d.title))?.body ?? "";
    const shown = details.filter((d) => !/^(Dimensions|Materials?)/i.test(d.title)).slice(0, 5);
    const own = byProduct.get(p.id) ?? [];
    const interior = own.find((x) => x.kind === "interior")?.url ?? null;
    // the product on a plain background: a photo labelled so, else the first one that is not a room scene
    const cutout = own.find((x) => x.kind === "cutout")?.url ?? own.find((x) => x.kind !== "interior")?.url ?? null;
    return {
      id: p.id,
      sku: p.sku ?? "",
      dimensions: row(/^Dimensions/i),
      materials: row(/^Materials?/i),
      specs: shown,
      description: description.length > 700 ? `${description.slice(0, 700).replace(/\s+\S*$/, "")}…` : description,
      cutoutUrl: cutout,
      interiorUrl: interior,
    };
  });
}
