import { db } from "@/lib/db";

/**
 * Photos are stored once per design ("ProductPhoto" rows with a groupKey) and shown on every variant that has none of its own.
 * Before a variant's photos are changed it gets its own copy, so the other variants keep the shared ones.
 */
export async function ownPhotos(productId: string): Promise<void> {
  const own = await db.productPhoto.count({ where: { productId } });
  if (own > 0) return;
  const shared = await db.productImage.findMany({ where: { productId }, orderBy: { sort: "asc" } });
  if (!shared.length) return;
  await db.productPhoto.createMany({
    data: shared.map((i) => ({ productId, url: i.url, alt: i.alt, sort: i.sort })),
  });
}

/** Replaces all photos of one variant. */
export async function setProductPhotos(productId: string, photos: { url: string; alt?: string }[]): Promise<void> {
  await db.productPhoto.deleteMany({ where: { productId } });
  await db.productPhoto.createMany({ data: photos.map((p, n) => ({ productId, url: p.url, alt: p.alt ?? "", sort: n })) });
}
