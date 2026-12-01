"use client";

/**
 * Product page improvements shown with ?preview=1 (test pages for review before they replace the current layout):
 * grouped dropdown for long option lists, accessories as checkboxes, colour-temperature dots and short
 * explanations of lighting controls.
 */

import { useMemo } from "react";
import type { ProductVariant, ProductView } from "@/lib/product-page";

type V = ProductVariant;

/** the variant a click on (axis, value) leads to: keeps the other current choices, earlier rows weigh most */
export function pickVariant(product: ProductView, current: V, axis: string, value: string): V | undefined {
  const keys = product.axes.map((a) => a.key);
  const score = (v: V) => keys.reduce((n, k, i) => n + (k !== axis && v.attrs[k] === current.attrs[k] ? 2 ** (keys.length - i) : 0), 0);
  return product.variants.filter((v) => v.attrs[axis] === value).reduce<V | undefined>((best, v) => (!best || score(v) > score(best) ? v : best), undefined);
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
  const m = text.match(/\n*([^\n]*(?:Accessories|Aksesuarai|Priedai)[^\n]*:)\n+((?:• [^\n]+(?:\n+|$))+)/i);
  if (!m) return { text, items: [] };
  const items = m[2]
    .split("\n")
    .filter((l) => l.startsWith("• "))
    .map((l) => {
      const s = l.slice(2);
      const i = s.lastIndexOf(": ");
      return i > 0 ? { name: s.slice(0, i), price: s.slice(i + 2) } : { name: s, price: "" };
    });
  return { text: text.replace(m[0], "\n\n").trim(), items };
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

/** a size-like token: 120, 110x210, 62”99x1”18, 120-155, queen, king, 4-seaters */
const SIZE = /^(\d+(?:[.,”"]\d+)?(?:x\d+(?:[.,”"]\d+)?)*(?:-\d+)?|queen|king|\d+-seaters?|single)$/i;

type Parts = [string, string, string, string];

/**
 * Splits combined option names into four parts — element, version (upper-case words), size, style:
 * "Headboard LOW 120 quilt" → [Headboard, LOW, 120, quilt]; "Double spring base - 110x210 ball" → [Double spring base, "", 110x210, ball];
 * "Arm cushion PLUS" → [Arm cushion, PLUS, "", ""]; "PO35 – 2-seater sofa with armrests, …" → [Sofa with armrests, "", 2, PO35].
 * null when the names do not split usefully.
 */
export function factorValues(values: string[]): Map<string, Parts> | null {
  const out = new Map<string, Parts>();
  // a " - tail" repeated on many names is the model name again ("Corner unit 175 - timothy"), not a choice
  const tails = new Map<string, number>();
  for (const v of values) {
    const t = v.split(" - ").slice(1).join(" - ").toLowerCase().replace(/\s*kuoio$/, "");
    if (t) tails.set(t, (tails.get(t) ?? 0) + 1);
  }
  const boiler = (t: string) => (tails.get(t.toLowerCase().replace(/\s*kuoio$/, "")) ?? 0) >= values.length * 0.3;
  const seats = (x: string) => (/^single$/i.test(x) ? "1" : x.replace(/[-\s]?seaters?$/i, ""));
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const isCaps = (w: string) => /^[A-ZÀ-Þ]{3,}$/.test(w);
  for (const v of values) {
    const dash = v.split(" – ");
    if (dash.length > 1) {
      const desc = dash.slice(1).join(" – ").split(",")[0];
      const m = desc.match(/^(\d+[-\s]?seaters?|single)\s+(.*)$/i);
      out.set(v, m ? [cap(m[2]), "", seats(m[1]), dash[0]] : [cap(desc), "", "", dash[0]]);
      continue;
    }
    const [head, ...tailParts] = v.split(" - ");
    const rawTail = tailParts.join(" - ");
    const tail = boiler(rawTail) ? (/kuoio$/i.test(rawTail) && !/kuoio/i.test(head) ? "KUOIO" : "") : rawTail;
    const words = [...head.split(/\s+/), ...(tail ? ["-", ...tail.split(/\s+/)] : [])].filter((w) => w && w !== "*");
    const caps = Array.from(new Set(words.filter(isCaps)));
    const rest = words.filter((w) => !isCaps(w));
    const si = rest.findIndex((w) => SIZE.test(w));
    const dashAt = rest.indexOf("-");
    const elementEnd = Math.min(si >= 0 ? si : rest.length, dashAt >= 0 ? dashAt : rest.length);
    const element = rest.slice(0, elementEnd).filter((w) => w !== "-").join(" ");
    const after = rest.slice(elementEnd).filter((w) => w !== "-");
    // every size token goes to the size ("160 · 175x210", "48 · 60"), the words to the style
    const size = after.filter((w) => SIZE.test(w)).join(" · ");
    const style = after.filter((w) => !SIZE.test(w)).join(" ");
    out.set(v, [element || v, caps.join(" "), size, style]);
  }
  const dims = [0, 1, 2, 3].map((i) => new Set(Array.from(out.values()).map((p) => p[i])).size);
  // useful only when the element row stays short and at least two parts vary
  if (dims.filter((d) => d > 1).length < 2 || dims[0] > Math.max(20, values.length / 3)) return null;
  return out;
}

/** a long option row as up to four short rows (element / version / size / style) that cascade */
export function SplitSelect({
  values,
  current,
  onChange,
  labels,
  standard,
}: {
  values: string[];
  current: string | undefined;
  onChange: (v: string) => void;
  labels: [string, string, string, string];
  standard: string;
}) {
  const parts = useMemo(() => factorValues(values)!, [values]);
  const cur = (current && parts.get(current)) || parts.get(values[0])!;
  const choose = (i: number, val: string) => {
    const want = [...cur] as Parts;
    want[i] = val;
    const ranked = values
      .filter((v) => parts.get(v)![i] === val)
      .map((v) => ({
        v,
        n: [0, 1, 2, 3].filter((k) => k !== i && parts.get(v)![k] === want[k]).length + ([0, 1, 2, 3].filter((k) => k < i).every((k) => parts.get(v)![k] === want[k]) ? 10 : 0),
      }))
      .sort((a, b) => b.n - a.n);
    if (ranked[0]) onChange(ranked[0].v);
  };
  return (
    <div className="flex flex-col gap-5">
      {[0, 1, 2, 3].map((i) => {
        const fits = values.filter((v) => [0, 1, 2, 3].filter((k) => k < i).every((k) => parts.get(v)![k] === cur[k]));
        const opts = Array.from(new Set(fits.map((v) => parts.get(v)![i])));
        if (opts.length < 2 && !opts[0]) return null;
        return (
          <div key={i} className="flex flex-col gap-3">
            <p className="text-[14px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">
              {labels[i]}: <span className="normal-case">{cur[i] || standard}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {opts.map((o) => (
                <button
                  key={o || "-"}
                  type="button"
                  aria-pressed={o === cur[i]}
                  onClick={() => choose(i, o)}
                  className={
                    "flex items-center justify-center border p-[10px] text-[14px] leading-none tracking-[-0.04em] transition-colors duration-300 " +
                    (o === cur[i] ? "border-[#1f1f1f] bg-[#1f1f1f] text-white" : "border-[#e2e2e2] text-black hover:border-dark")
                  }
                >
                  {o || standard}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
