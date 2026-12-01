"use client";

/**
 * Product page improvements shown with ?preview=1 (test pages for review before they replace the current layout):
 * grouped dropdown for long option lists, price difference on options, all-variants table, accessories as
 * checkboxes, colour-temperature dots and short explanations of lighting controls.
 */

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { ProductVariant, ProductView } from "@/lib/product-page";

type V = ProductVariant;

/** the variant a click on (axis, value) leads to: keeps the other current choices, earlier rows weigh most */
export function pickVariant(product: ProductView, current: V, axis: string, value: string): V | undefined {
  const keys = product.axes.map((a) => a.key);
  const score = (v: V) => keys.reduce((n, k, i) => n + (k !== axis && v.attrs[k] === current.attrs[k] ? 2 ** (keys.length - i) : 0), 0);
  return product.variants.filter((v) => v.attrs[axis] === value).reduce<V | undefined>((best, v) => (!best || score(v) > score(best) ? v : best), undefined);
}

const eur = (cents: number) => `${Math.round(Math.abs(cents) / 100).toLocaleString("lt-LT")} €`;

/** "+120 €" / "−40 €" against the current variant; nothing when equal */
export function delta(product: ProductView, current: V, axis: string, value: string): string | null {
  const to = pickVariant(product, current, axis, value);
  if (!to || to.id === current.id) return null;
  const d = to.priceCents - current.priceCents;
  if (Math.abs(d) < 100) return null;
  return `${d > 0 ? "+" : "−"}${eur(d)}`;
}

/** group of a long option value: "Headboard LOW 120 quilt" → "Headboard LOW"; "PO86 – 4-seater sofa with armrests, …" → "sofa with armrests" */
export function groupOf(value: string): string {
  const dash = value.split(" – ");
  if (dash.length > 1) {
    const d = dash.slice(1).join(" – ").split(",")[0];
    return d.replace(/^\d+[-\s]?seaters?\s*/i, "").replace(/^\d+[-\s]?/, "").trim() || d;
  }
  const words = value.split(" ");
  const i = words.findIndex((w) => /\d/.test(w));
  return (i > 0 ? words.slice(0, i) : words.slice(0, 1)).join(" ");
}

/** a long option row as one dropdown with groups; the option text drops the group prefix and adds the price difference */
export function GroupedSelect({
  values,
  current,
  onChange,
  suffix,
}: {
  values: string[];
  current: string | undefined;
  onChange: (v: string) => void;
  /** e.g. the price difference, appended to the option text */
  suffix: (v: string) => string;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const v of values) m.set(groupOf(v), [...(m.get(groupOf(v)) ?? []), v]);
    return Array.from(m.entries());
  }, [values]);
  const short = (g: string, v: string) => (v.startsWith(g + " ") ? v.slice(g.length + 1) : v);
  return (
    <select
      value={current ?? ""}
      onChange={(e) => onChange(e.target.value)}
      className="h-[42px] w-full border border-[#1f1f1f] bg-transparent px-3 text-[14px] tracking-[-0.04em] text-black focus:outline-none"
    >
      {groups.length > 1
        ? groups.map(([g, vs]) => (
            <optgroup key={g} label={`${g} (${vs.length})`}>
              {vs.map((v) => (
                <option key={v} value={v}>
                  {short(g, v) + suffix(v)}
                </option>
              ))}
            </optgroup>
          ))
        : values.map((v) => (
            <option key={v} value={v}>
              {v + suffix(v)}
            </option>
          ))}
    </select>
  );
}

/** warm–cool colour of "2700K" / "3000K" / "4000K" values */
export function kelvinColour(value: string): string | null {
  const m = value.match(/(\d{4})\s*K/i);
  if (!m) return null;
  const k = Number(m[1]);
  return k <= 2200 ? "#ffb35c" : k <= 2700 ? "#ffc982" : k <= 3000 ? "#ffdcaa" : k <= 3500 ? "#fff0d6" : k <= 4000 ? "#f6f6f2" : "#e4efff";
}

/** short explanations of lighting control / dimming terms */
const CONTROL_HELP: [RegExp, { en: string; lt: string }][] = [
  [/dali/i, { en: "DALI: digital dimming through a building / smart-home control system.", lt: "DALI: skaitmeninis reguliavimas per pastato ar išmaniųjų namų valdymo sistemą." }],
  [/push/i, { en: "Push: dimming with a standard push-button wall switch.", lt: "Push: šviesumas reguliuojamas paprastu mygtukiniu jungikliu." }],
  [/1-10\s*v|0-10\s*v/i, { en: "1-10V: analogue dimming with a 1-10V dimmer.", lt: "1-10V: analoginis reguliavimas 1-10V reguliatoriumi." }],
  [/triac|phase/i, { en: "TRIAC / phase cut: works with a standard wall dimmer.", lt: "TRIAC / fazės pjūvis: veikia su įprastu sieniniu reguliatoriumi." }],
  [/casambi|bluetooth|app/i, { en: "Casambi / app: dimming and scenes from a phone app.", lt: "Casambi / programėlė: reguliavimas ir scenos telefono programėle." }],
  [/on\s*\/?\s*off|switch/i, { en: "On/Off: switched only, not dimmable.", lt: "On/Off: tik įjungiama ir išjungiama, nereguliuojama." }],
  [/endless/i, { en: "Endless: rotating touch dimmer on the lamp.", lt: "Endless: sukamas jutiklinis reguliatorius ant šviestuvo." }],
];
export function controlHelp(value: string, lt: boolean): string | null {
  const hits = CONTROL_HELP.filter(([re]) => re.test(value)).map(([, h]) => (lt ? h.lt : h.en));
  return hits.length ? hits.join(" ") : null;
}

/** "Accessories (price incl. VAT):\n• Name: 120 €\n…" blocks of the description, split off as a list */
export function splitAccessories(text: string): { text: string; items: { name: string; price: string }[] } {
  const m = text.match(/\n*([^\n]*(?:Accessories|Aksesuarai|Priedai)[^\n]*:)\n((?:• [^\n]+\n?)+)/i);
  if (!m) return { text, items: [] };
  const items = m[2]
    .split("\n")
    .filter((l) => l.startsWith("• "))
    .map((l) => {
      const s = l.slice(2);
      const i = s.lastIndexOf(": ");
      return i > 0 ? { name: s.slice(0, i), price: s.slice(i + 2) } : { name: s, price: "" };
    });
  return { text: text.replace(m[0], "").trim(), items };
}

export function AccessoryList({
  items,
  picked,
  onToggle,
  title,
  hint,
}: {
  items: { name: string; price: string }[];
  picked: string[];
  onToggle: (name: string) => void;
  title: string;
  hint: string;
}) {
  if (!items.length) return null;
  return (
    <div className="flex w-full max-w-[448px] flex-col gap-3">
      <p className="text-[16px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">{title}</p>
      <div className="flex flex-col divide-y divide-[#e2e2e2] border border-[#e2e2e2]">
        {items.map((i) => (
          <label key={i.name} className="flex cursor-pointer items-start gap-3 px-3 py-[10px] text-[14px] leading-[1.3] tracking-[-0.04em] hover:bg-white">
            <input type="checkbox" checked={picked.includes(i.name)} onChange={() => onToggle(i.name)} className="mt-[3px] accent-[#1f1f1f]" />
            <span className="flex-1">{i.name}</span>
            <span className="shrink-0 text-secondary">{i.price}</span>
          </label>
        ))}
      </div>
      <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">{hint}</p>
    </div>
  );
}

/**
 * Every variant with its options and price. By default only the variants that share the current choices of the
 * later rows (finish, covering…) — the sizes / models side by side; "show all" lists the whole card.
 */
export function VariantTable({
  product,
  current,
  onPick,
  hidden,
  title,
  showAll,
  showLess,
}: {
  product: ProductView;
  current: V;
  onPick: (id: string) => void;
  hidden: string[];
  title: string;
  showAll: (n: number) => string;
  showLess: string;
}) {
  const [all, setAll] = useState(false);
  const cols = product.axes.map((a) => a.key).filter((k) => !hidden.includes(k) && product.variants.some((v) => v.attrs[k]));
  const first = cols[0];
  const same = product.variants.filter((v) => cols.slice(1).every((k) => v.attrs[k] === current.attrs[k]));
  const rows = all || same.length < 2 ? product.variants : same;
  const shown = all ? cols : [first, ...cols.slice(1).filter((k) => new Set(rows.map((v) => v.attrs[k])).size > 1)];
  if (product.variants.length < 3 || !first) return null;
  return (
    <div className="flex w-full max-w-[504px] flex-col gap-3">
      <p className="text-[16px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">{title}</p>
      {!all && same.length >= 2 && cols.length > 1 && (
        <p className="text-[12px] leading-[1.35] tracking-[-0.02em] text-secondary">
          {cols
            .slice(1)
            .map((k) => current.attrs[k])
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <div className="max-h-[420px] overflow-auto border border-[#e2e2e2]">
        <table className="w-full border-collapse text-left text-[13px] leading-[1.3] tracking-[-0.03em]">
          <tbody>
            {rows.map((v) => (
              <tr
                key={v.id}
                onClick={() => onPick(v.id)}
                className={cn("cursor-pointer border-b border-[#eee] last:border-0", v.id === current.id ? "bg-[#1f1f1f] text-white" : "hover:bg-white")}
              >
                {shown.map((k) => (
                  <td key={k} className="px-3 py-2 align-top">
                    {v.attrs[k] ?? ""}
                  </td>
                ))}
                <td className="whitespace-nowrap px-3 py-2 text-right align-top">{v.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {product.variants.length > same.length && same.length >= 2 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="self-start text-[13px] underline underline-offset-4 hover:text-secondary">
          {all ? showLess : showAll(product.variants.length)}
        </button>
      )}
    </div>
  );
}
