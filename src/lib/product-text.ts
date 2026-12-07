import { db } from "@/lib/db";

/**
 * Variants of one design that share a description store "" in Product.description and keep the text once in ProductText.
 * Every place that reads a product's description passes its rows through here first: rows with an empty description get the
 * shared one of their group (rows that keep their own text are left as they are).
 */
export async function fillDescriptions<T extends { description: string; groupKey: string | null }>(rows: T[]): Promise<T[]> {
  const keys = [...new Set(rows.filter((r) => !r.description && r.groupKey).map((r) => r.groupKey as string))];
  if (!keys.length) return rows;
  const texts = await db.productText.findMany({ where: { groupKey: { in: keys } } });
  const byKey = new Map(texts.map((t) => [t.groupKey, t.description]));
  for (const r of rows) {
    if (!r.description && r.groupKey) r.description = byKey.get(r.groupKey) ?? "";
  }
  return rows;
}
