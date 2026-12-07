/**
 * Price lists often print one option line per size × fabric group ("Upholstered headboard L, for
 * 100 × 200 cm – Fabric group 1: 1 606 €", "… – Fabric group 2: 1 721 €", …), which turns a product
 * description into a 40–60 line list. This folds such runs into one line per option and, when the
 * options are printed per bed / table size, keeps only the lines for the size the visitor picked.
 * It works on the shown (already translated) text, so it does not depend on the language.
 */

const BULLET = /^\s*•\s*/;
// "…: 1 606 €" / "…: 202.07 €" / "…: 1 104 € / 1 235 €"
const PRICED = /^(.*\S)\s*:\s*((?:\d[\d\s .,]*\s?€)(?:\s*\/\s*\d[\d\s .,]*\s?€)*)\s*$/;
const SIZE = /(\d{2,3})\s*[×x]\s*(\d{2,3})/g;

type Priced = { text: string; price: string };

const parse = (line: string): Priced | null => {
  if (!BULLET.test(line)) return null;
  const m = line.replace(BULLET, "").match(PRICED);
  return m ? { text: m[1].replace(/\s+/g, " "), price: m[2] } : null;
};

const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** common leading words of all texts */
function commonPrefix(texts: string[][]): number {
  let n = 0;
  for (;;) {
    const w = texts[0][n];
    if (w === undefined || texts.some((t) => t[n] !== w || t.length <= n + 1)) return n;
    n++;
  }
}

/** common trailing words (not overlapping the prefix) */
function commonSuffix(texts: string[][], prefix: number): number {
  let n = 0;
  for (;;) {
    const w = texts[0][texts[0].length - 1 - n];
    if (w === undefined || texts.some((t) => t.length - 1 - n <= prefix || t[t.length - 1 - n] !== w)) return n;
    n++;
  }
}

const trimJoin = (s: string) => s.replace(/[\s,;:–-]+$/, "").replace(/^[\s,;:–-]+/, "");

/** one folded line for a run of priced lines that differ only in a short middle part */
function fold(run: Priced[]): string {
  const t = run.map((r) => words(r.text));
  const p = commonPrefix(t);
  const s = commonSuffix(t, p);
  let head = t[0].slice(0, p).join(" ");
  const tail = s ? t[0].slice(t[0].length - s).join(" ") : "";
  let vars = t.map((w) => w.slice(p, w.length - s).join(" "));
  // "(fabric group" + "G1)" → keep the bracket together with the varying part
  const open = head.lastIndexOf("(");
  if (open >= 0 && head.indexOf(")", open) < 0) {
    const cut = head.slice(open + 1);
    head = head.slice(0, open);
    vars = vars.map((v) => `${cut} ${v}`.replace(/\)\s*$/, "").trim());
  } else if (tail) {
    // "…, Customer's" + "fabric (COM)" + "(per metre)" → the dangling words go with the varying part
    const hw = words(head);
    let k = hw.length;
    while (k > 1 && !/[,;)–]$/.test(hw[k - 1]) && hw[k - 1] !== "–") k--;
    if (k > 1 && k < hw.length) {
      const cut = hw.slice(k).join(" ");
      head = hw.slice(0, k).join(" ");
      vars = vars.map((v) => `${cut} ${v}`.trim());
    }
  }
  const label = trimJoin([trimJoin(head), tail].filter(Boolean).join(" "));
  return `• ${label}: ${vars.map((v, i) => `${trimJoin(v)} – ${run[i].price}`).join(" · ")}`;
}

/** the varying parts stay short and carry no article codes ("(KER0222)") of their own */
function shortVars(t: string[][]): boolean {
  const p = commonPrefix(t);
  const s = commonSuffix(t, p);
  return t.every((w) => {
    const v = w.slice(p, w.length - s).join(" ");
    return v.length <= 40 && !/\([A-Z0-9.]{4,}\)/.test(v);
  });
}

/** true when the run's lines share most of their text and only a short part changes */
function foldable(run: Priced[]): boolean {
  if (run.length < 2) return false;
  const t = run.map((r) => words(r.text));
  const p = commonPrefix(t);
  if (!p) return false;
  const s = commonSuffix(t, p);
  const shared = t[0].slice(0, p).join(" ").length + (s ? t[0].slice(t[0].length - s).join(" ").length : 0);
  const shortest = Math.min(...run.map((r) => r.text.length));
  return shared >= 12 && shared >= shortest * 0.45 && t.every((w) => {
    const v = w.slice(p, w.length - s).join(" ");
    return v.length > 0 && v.length <= 48 && !v.includes(":");
  });
}

function foldRuns(lines: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const run: Priced[] = [];
    const first = parse(lines[i]);
    if (first && !first.price.includes("/")) {
      run.push(first);
      // grow the run while the lines keep sharing most of their text (the shared part may shrink a
      // little, e.g. "… – Fabric group 1/2/3" followed by "… – COM / COL")
      for (let j = i + 1; j < lines.length; j++) {
        const r = parse(lines[j]);
        if (!r || r.price.includes("/")) break; // one line with several prices ("773 € / 868 €") is not folded into a run
        const t = [...run, r].map((x) => words(x.text));
        const pre = commonPrefix(t);
        const suf = commonSuffix(t, pre);
        const shared = t[0].slice(0, pre).join(" ").length + (suf ? t[0].slice(t[0].length - suf).join(" ").length : 0);
        const shortest = Math.min(...[...run, r].map((x) => x.text.length));
        if (shared < 12 || shared < shortest * 0.5 || !shortVars(t)) break;
        run.push(r);
      }
    }
    if (run.length >= 3 && foldable(run)) {
      out.push(fold(run));
      i += run.length;
      continue;
    }
    out.push(lines[i]);
    i++;
  }
  return out;
}

/** drops option lines printed for other sizes when some lines are for the chosen size */
function keepChosenSize(lines: string[], attrs: Record<string, string>): string[] {
  const sizes = Object.values(attrs).flatMap((v) => [...v.matchAll(SIZE)].map((m) => `${m[1]}×${m[2]}`));
  if (!sizes.length) return lines;
  const sizesOf = (l: string) => [...l.matchAll(SIZE)].map((m) => `${m[1]}×${m[2]}`);
  const priced = lines.filter((l) => parse(l));
  if (!priced.some((l) => sizesOf(l).some((s) => sizes.includes(s)))) return lines;
  return lines.filter((l) => {
    if (!parse(l)) return true;
    const own = sizesOf(l);
    return !own.length || own.some((s) => sizes.includes(s));
  });
}

/**
 * Options printed per numbered item ("Composition 1: …", "Composition 2: …", …): when the chosen variant is one of
 * them (its attribute starts with "Composition 3"), the lines for the other numbers are dropped.
 */
function keepChosenNumbered(lines: string[], attrs: Record<string, string>): string[] {
  const chosen = Object.values(attrs)
    .map((v) => v.match(/^([^\W\d_][\w'’-]*(?: [^\W\d_][\w'’-]*)?)\s(\d{1,3})(?!\d)/u))
    .filter((m): m is RegExpMatchArray => m !== null && /^(composition|kompozicija|konfigūracija|configuration)$/i.test(m[1]))
    .map((m) => ({ word: m[1], n: m[2] }));
  let out = lines;
  for (const { word, n } of chosen) {
    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const family = new RegExp(`(?:^|[^\\p{L}])${esc} (\\d{1,3})(?!\\d)`, "gu");
    const numbersOf = (l: string) => [...l.matchAll(family)].map((m) => m[1]);
    const priced = out.filter((l) => parse(l));
    if (!priced.some((l) => numbersOf(l).includes(n))) continue;
    out = out.filter((l) => {
      if (!parse(l)) return true;
      const own = numbersOf(l);
      return !own.length || own.includes(n);
    });
  }
  return out;
}

export function compactOptions(text: string, attrs: Record<string, string> = {}): string {
  if (!text || !text.includes("•")) return text;
  const all = text.split("\n");
  const isBullet = (l: string | undefined) => l !== undefined && BULLET.test(l);
  // bullets separated by empty lines (as in the translated text): drop those empty lines while
  // folding and put them back afterwards, so hidden / folded lines leave no gaps
  const spaced = all.some((l, i) => !l.trim() && isBullet(all[i - 1]) && isBullet(all[i + 1]));
  const lines = all.filter((l, i) => {
    if (l.trim()) return true;
    const prev = all.slice(0, i).reverse().find((x) => x.trim());
    const next = all.slice(i + 1).find((x) => x.trim());
    return !(isBullet(prev) && isBullet(next));
  });
  const out = foldRuns(keepChosenNumbered(keepChosenSize(lines, attrs), attrs));
  return out.map((l, i) => (spaced && i > 0 && isBullet(l) && isBullet(out[i - 1]) ? `\n${l}` : l)).join("\n");
}
