"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/auth";
import { deriveVariant } from "@/lib/variants";

/** design (group key) of a product, found by SKU, slug or product id */
async function designOf(ref: string): Promise<string | null> {
  const r = ref.trim().replace(/^.*\/catalogue\//, "").replace(/[?#].*$/, "");
  if (!r) return null;
  const p = await db.product.findFirst({ where: { OR: [{ sku: r }, { slug: r }, { id: r }] }, select: { groupKey: true, name: true, id: true } });
  if (!p) return null;
  return p.groupKey ?? deriveVariant(p).groupKey;
}

/** Links an accessory (any variant of it: SKU, slug or link) to the design of `productId`. */
export async function addAccessory(productId: string, formData: FormData) {
  await requireEditor();
  const product = await db.product.findUnique({ where: { id: productId }, select: { groupKey: true, name: true, id: true, slug: true } });
  if (!product) return;
  const groupKey = product.groupKey ?? deriveVariant(product).groupKey;
  const accessoryKey = await designOf(String(formData.get("ref") ?? ""));
  if (!accessoryKey || accessoryKey === groupKey) return;
  const required = formData.get("required") === "on";
  const sort = await db.productAccessory.count({ where: { groupKey } });
  await db.productAccessory.upsert({
    where: { groupKey_accessoryKey: { groupKey, accessoryKey } },
    create: { groupKey, accessoryKey, required, sort },
    update: { required },
  });
  revalidatePath(`/admin/products/${productId}`);
  revalidatePath(`/catalogue/${product.slug}`);
}

export async function setAccessoryRequired(id: string, productId: string, required: boolean) {
  await requireEditor();
  await db.productAccessory.update({ where: { id }, data: { required } });
  revalidatePath(`/admin/products/${productId}`);
}

export async function removeAccessory(id: string, productId: string) {
  await requireEditor();
  await db.productAccessory.delete({ where: { id } }).catch(() => null);
  revalidatePath(`/admin/products/${productId}`);
}
