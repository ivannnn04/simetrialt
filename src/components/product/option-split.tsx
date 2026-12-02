"use client";

/**
 * Long option rows (Meridiani Tuyo: 221 models, LUXY Ponte: 85) shown as a few short rows instead of one wall of
 * buttons: combined names are split into element / version / size / style ("Headboard LOW 120 quilt"), or, when
 * they do not split, grouped into categories ("Sofa with armrests" → its models).
 */

import { useMemo } from "react";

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

/** a size-like token: 120, 110x210, 62”99x1”18, 120-155, queen, king, 4-seaters */
const SIZE = /^(Ø?\d+(?:[.,”"]\d+)?(?:x\d+(?:[.,”"]\d+)?)*(?:-\d+)?(?:cm)?|queen|king|\d+-seaters?|single)$/i;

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
    // "3,5 seater arm L/R": the size comes first, the element follows it
    const lead = si === 0 ? 1 : 0;
    const elementEnd = lead ? (dashAt >= 0 ? dashAt : rest.length) : Math.min(si >= 0 ? si : rest.length, dashAt >= 0 ? dashAt : rest.length);
    const element = rest.slice(lead, elementEnd).filter((w) => w !== "-").join(" ");
    const after = [...rest.slice(0, lead), ...rest.slice(elementEnd)].filter((w) => w !== "-");
    // every size token goes to the size ("160 · 175x210", "48 · 60"), the words to the style
    const size = after.filter((w) => SIZE.test(w)).join(" · ");
    const style = after.filter((w) => !SIZE.test(w)).join(" ");
    out.set(v, [element || v, caps.join(" "), size, style]);
  }
  const dims = [0, 1, 2, 3].map((i) => new Set(Array.from(out.values()).map((p) => p[i])).size);
  // useful only when the element row stays short and at least two parts vary
  if (dims.filter((d) => d > 1).length < 2 || dims[0] > Math.max(20, values.length / 3)) return groupValues(values);
  return out;
}

/**
 * Kinds of pieces in a modular system, in display order: "9015 – Open curved element 100" → curved elements,
 * "GUE01 – Composition (…)" → compositions. English and Lithuanian (translated pages) words.
 */
const KINDS: [RegExp, string, string][] = [
  [/sofa|armchair|seater|chair|fotel|kėd|vietė/i, "Sofas & armchairs", "Sofos ir foteliai"],
  [/curved|lenkt/i, "Curved elements", "Lenkti moduliai"],
  [/peninsula|chaise|longue|dormeuse|daybed|meridien|šezlong|kušet|gult|pusiasal/i, "Chaise longues & peninsulas", "Šezlongai ir pusiasaliai"],
  [/corner|kampin/i, "Corner elements", "Kampiniai moduliai"],
  [/element|module|unit|terminal|modul|galin/i, "Elements", "Moduliai"],
  [/pouf|ottoman|footstool|pufas|pufai/i, "Poufs", "Pufai"],
  [/cushion|pillow|armrest|backrest|panel|table|tray|cover|pagalv|porank|atlo|staliuk|užval/i, "Accessories", "Priedai"],
];
const COMPOSITION = /compos|kompozic/i;
const LITHUANIAN = /[ąčęėįšųūž]|kompozic|modul|fotel|sofa su|pufas/i;

/** a modular system's options by kind of piece (sofas & armchairs, elements, curved elements, compositions…), or null */
function kindValues(values: string[]): Map<string, Parts> | null {
  const lt = values.some((v) => LITHUANIAN.test(v));
  const kindOf = (v: string) => {
    const desc = v.split(" – ").slice(1).join(" – ") || v;
    // a composition lists its pieces in brackets: it is a composition whatever the pieces are
    if (COMPOSITION.test(desc.replace(/\(.*$/, ""))) return lt ? "Kompozicijos" : "Compositions";
    const k = KINDS.find(([re]) => re.test(desc.replace(/\(.*$/, "")));
    return k ? (lt ? k[2] : k[1]) : lt ? "Kita" : "Other";
  };
  const kinds = values.map(kindOf);
  const distinct = new Set(kinds);
  const other = kinds.filter((k) => k === "Other" || k === "Kita").length;
  if (distinct.size < 2 || distinct.size > 8 || other > values.length / 3) return null;
  return new Map(values.map((v, i) => [v, [kinds[i], "", "", v] as Parts]));
}

/** no useful split: categories by name ("Sofa with armrests") with the options inside, when that groups well */
function groupValues(values: string[]): Map<string, Parts> | null {
  const byKind = kindValues(values);
  if (byKind) return byKind;
  const groups = new Set(values.map(groupOf));
  if (groups.size < 2 || groups.size > Math.max(12, values.length / 3)) return null;
  return new Map(
    values.map((v) => {
      const g = groupOf(v);
      return [v, [g.charAt(0).toUpperCase() + g.slice(1), "", "", v.startsWith(g + " ") ? v.slice(g.length + 1) : v] as Parts];
    })
  );
}

/** numbers of a size value: "160 × 90 cm" → [160, 90]; "Ø 120 cm (h 75 cm)" → [120] */
const sizeNumbers = (v: string) => (v.replace(/\(.*?\)/g, "").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));
/** smaller sizes first: by the first number, then the second */
const bySize = (a: string, b: string) => {
  const x = sizeNumbers(a), y = sizeNumbers(b);
  return (x[0] ?? 0) - (y[0] ?? 0) || (x[1] ?? 0) - (y[1] ?? 0);
};

/**
 * Long rows of other options (sizes, coverings, finishes, colours: more than 16 choices) as two rows, a group then the
 * choice: sizes by shape (round / square / rectangular), or by depth when every size is rectangular; other options by
 * their leading words ("Fabric", "Faux leather", "Leather", "Bimaterial"; "matte white"; "swivel base in any lacquer").
 * The group label is returned with the parts ("Shape", "Depth", "Type"). null when nothing groups well.
 */
export function groupLong(values: string[], axis: string): { parts: Map<string, Parts>; label: string } | null {
  const fit = (groups: string[]) => {
    const n = new Set(groups).size;
    return n >= 2 && n <= Math.max(8, Math.ceil(values.length / 3));
  };
  // "Size:depth": the card has its own Shape option, so sizes are grouped by depth only
  if (/^size(:depth)?$/i.test(axis)) {
    const shape = (v: string) => {
      if (/Ø|diam/i.test(v)) return "Round";
      const [a, b] = sizeNumbers(v);
      if (b == null) return "Other";
      return a === b ? "Square" : "Rectangular";
    };
    const shapes = values.map(shape);
    if (!/:depth$/i.test(axis) && fit(shapes) && shapes.filter((s) => s === "Other").length <= values.length / 4)
      return { label: "Shape", parts: new Map(values.map((v, i) => [v, [shapes[i], "", "", v] as Parts] as const).sort((x, y) => bySize(x[0], y[0]))) };
    // all rectangular: the depth (the smaller side) first, then the length
    const depth = values.map((v) => {
      if (/Ø|diam/i.test(v)) return "Round";
      const [a, b] = sizeNumbers(v);
      return b == null ? "" : `${Math.min(a, b)} cm`;
    });
    if (depth.every(Boolean) && fit(depth)) {
      const order = Array.from(new Set(depth)).sort((x, y) => (parseFloat(x) || 1e9) - (parseFloat(y) || 1e9));
      const parts = new Map(values.map((v, i) => [v, [depth[i], "", "", v] as Parts]));
      return { label: "Depth", parts: new Map([...parts].sort((x, y) => order.indexOf(x[1][0]) - order.indexOf(y[1][0]) || bySize(x[0], y[0]))) };
    }
    return null;
  }
  // leading words: up to " cat.", ": ", ", " or " ("
  const lead = (v: string) => {
    const m = v.match(/^(.*?)(?=\s+cat\.|\s+kat\.|:\s|,\s|\s\()/i);
    return (m ? m[1] : v).trim();
  };
  const leads = values.map(lead);
  if (fit(leads) && leads.some((l, i) => l !== values[i])) {
    // the choice without its group words when that stays readable and unique ("Bimaterial: seat … cat. A" → "seat … cat. A")
    const rest = values.map((v, i) => {
      const r = v.slice(leads[i].length).replace(/^\s*[:,]\s*/, "").trim();
      return /^[:,]/.test(v.slice(leads[i].length).trim()) && r.length >= 3 ? r.charAt(0).toUpperCase() + r.slice(1) : v;
    });
    const unique = values.every((_, i) => values.filter((__, j) => leads[j] === leads[i] && rest[j] === rest[i]).length === 1);
    return { label: "Type", parts: new Map(values.map((v, i) => [v, [leads[i].charAt(0).toUpperCase() + leads[i].slice(1), "", "", unique ? rest[i] : v] as Parts])) };
  }
  const g = groupValues(values);
  return g ? { label: "Type", parts: g } : null;
}

/** a long option row as up to four short rows (element / version / size / style) that cascade */
export function SplitSelect({
  values,
  current,
  onChange,
  labels,
  standard,
  axis,
  tr = (x: string) => x,
}: {
  values: string[];
  current: string | undefined;
  onChange: (v: string) => void;
  labels: [string, string, string, string];
  standard: string;
  /** a non-model option (size, covering, finish…): grouped by groupLong instead of split into element / size / style */
  axis?: string;
  /** translates a group name ("Round", "Square") */
  tr?: (s: string) => string;
}) {
  const parts = useMemo(() => (axis ? groupLong(values, axis)!.parts : factorValues(values)!), [values, axis]);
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
        const fits = (axis ? Array.from(parts.keys()) : values).filter((v) => [0, 1, 2, 3].filter((k) => k < i).every((k) => parts.get(v)![k] === cur[k]));
        const opts = Array.from(new Set(fits.map((v) => parts.get(v)![i])));
        if (opts.length < 2 && !opts[0]) return null;
        return (
          <div key={i} className="flex flex-col gap-3">
            <p className="text-[14px] uppercase leading-[1.3] tracking-[-0.04em] text-[#2b2b2b]">
              {labels[i]}: <span className="normal-case">{(i === 0 && axis ? tr(cur[i]) : cur[i]) || standard}</span>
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
                  {(i === 0 && axis ? tr(o) : o) || standard}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
