import { createHash } from "crypto";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import type { ProductView } from "@/lib/product-page";

/**
 * Translations of catalogue text (descriptions, specifications, option values, colour names…).
 * Supplier data is English; each English text is translated once and stored in Setting
 * `tr:<locale>:<sha1 of the English text>`, so the same phrase is shared by every product and brand.
 * English pages show the original; a text without a translation stays English.
 */
export const translationKey = (locale: string, text: string) => `tr:${locale}:${createHash("sha1").update(text.trim()).digest("hex")}`;

export async function translationsFor(locale: Locale, texts: Iterable<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (locale === "en") return out;
  const unique = Array.from(new Set(Array.from(texts, (t) => t.trim()).filter(Boolean)));
  if (!unique.length) return out;
  const byKey = new Map(unique.map((t) => [translationKey(locale, t), t]));
  const keys = Array.from(byKey.keys());
  for (let i = 0; i < keys.length; i += 500) {
    const rows = await db.setting.findMany({ where: { key: { in: keys.slice(i, i + 500) } } });
    for (const r of rows) out.set(byKey.get(r.key)!, r.value);
  }
  return out;
}

/** Line by line, so a description shares translations with every product that has the same paragraph. */
const lines = (text: string) => text.split("\n");

/** The product page in the visitor's language: every text the page shows, translated where a translation exists. */
export async function localizeProduct(p: ProductView, locale: Locale): Promise<ProductView> {
  if (locale === "en") return p;
  const texts: string[] = [];
  const add = (s?: string | null) => {
    if (s) texts.push(...lines(s));
  };
  add(p.typology);
  add(p.description);
  p.details.forEach((d) => {
    add(d.body);
    d.swatches?.forEach((g) => (add(g.note), g.items.forEach((i) => (add(i.label), add(i.note)))));
  });
  p.axes.forEach((a) => a.values.forEach(add));
  p.variants.forEach((v) => {
    add(v.description);
    Object.values(v.attrs).forEach(add);
    v.details.forEach((d) => add(d.body));
  });
  p.choices?.forEach((g) => (add(g.note), g.items.forEach((i) => (add(i.label), add(i.note)))));
  p.related.forEach((r) => add(r.category));
  const tr = await translationsFor(locale, texts).catch(() => new Map<string, string>());
  if (!tr.size) return p;
  const one = (s: string) => tr.get(s.trim()) ?? s;
  const t = <T extends string | undefined | null>(s: T): T => (s ? (lines(s).map(one).join("\n") as T) : s);
  const attrs = (a: Record<string, string>) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, t(v)]));
  const groups = <G extends { note?: string; items: { label: string; note?: string }[] }>(gs?: G[]) =>
    gs?.map((g) => ({ ...g, note: t(g.note), items: g.items.map((i) => ({ ...i, label: t(i.label), note: t(i.note) })) }));
  return {
    ...p,
    typology: t(p.typology),
    description: t(p.description),
    details: p.details.map((d) => ({ ...d, body: t(d.body), swatches: groups(d.swatches) })),
    axes: p.axes.map((a) => ({ ...a, values: a.values.map((v) => t(v)) })),
    variants: p.variants.map((v) => ({
      ...v,
      description: t(v.description),
      attrs: attrs(v.attrs),
      label: Object.keys(v.attrs).length ? Object.values(attrs(v.attrs)).join(", ") : v.label,
      details: v.details.map((d) => ({ ...d, body: t(d.body) })),
    })),
    choices: groups(p.choices),
    related: p.related.map((r) => ({ ...r, category: t(r.category) })),
  };
}
