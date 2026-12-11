import { jsPDF } from "jspdf";
import { BODY, CREAM, INK, LINE, SECONDARY, registerFont } from "@/lib/album-pdf";
import { contain, loadCutout, loadPhotos, type Cutout } from "@/lib/album-pdf-kit";
import { richFileName, type RichPdfInput } from "@/lib/album-pdf-sheets";
import type { MoodboardBrief } from "@/actions/moodboard-brief";

type Slot = { x: number; y: number; w: number; h: number; side: "left" | "right" | "below" };

// A4 landscape (297 × 210). Slot 0 is the hero in the middle; the others are arranged around it like a styled collage.
const SLOTS: Slot[] = [
  { x: 96, y: 108, w: 106, h: 66, side: "below" }, // 0 hero
  { x: 122, y: 40, w: 54, h: 64, side: "below" }, // 1 hanging (light)
  { x: 26, y: 58, w: 46, h: 46, side: "left" }, // 2
  { x: 226, y: 56, w: 46, h: 50, side: "right" }, // 3
  { x: 34, y: 116, w: 52, h: 42, side: "left" }, // 4
  { x: 212, y: 120, w: 52, h: 42, side: "right" }, // 5
  { x: 22, y: 158, w: 46, h: 30, side: "left" }, // 6
  { x: 230, y: 160, w: 44, h: 28, side: "right" }, // 7
];

const LIGHT_RE = /light|lamp|pendant|chandelier|sconce|šviest|apšviet|lempa|sietyn|žibint/i;
const SEAT_RE = /sofa|sofos|couch|bed|lova|lovos|armchair|fotel|chair|kėd|seat|lounge|ottoman|pufas/i;
const TABLE_RE = /table|stal|desk|console|konsol|sideboard|komod|shelf|lentyn/i;

/** The product that carries the composition: a wide seat or a bed, else the largest photo. */
function pickHero(items: { category: string; name: string; c: Cutout }[]): number {
  let best = -1, score = -1;
  items.forEach((it, i) => {
    const s = (SEAT_RE.test(`${it.category} ${it.name}`) ? 2 : 0) + (it.c.w / it.c.h > 1.2 ? 1 : 0) + (LIGHT_RE.test(it.category) ? -2 : 0) + Math.min(it.c.w * it.c.h, 1e6) / 1e6;
    if (s > score) { score = s; best = i; }
  });
  return Math.max(0, best);
}

/**
 * "Moodboard": one creative A4 page — the album's products cut out and arranged around a hero piece (lights hang from
 * the top, seating and tables below), with a short styling caption beside each, a title and tagline, a colour palette
 * taken from the products and a closing line. The words come from an AI stylist when available, otherwise from the
 * product categories.
 */
export async function buildMoodPdf(input: RichPdfInput, brief: MoodboardBrief | null, order: number[]): Promise<{ doc: jsPDF; file: string }> {
  const L = input.labels;
  const R = L.rich;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const font = await registerFont(doc);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const all = input.groups.flatMap((g) => g.items);
  const picked = order.map((i) => all[i]).filter(Boolean).slice(0, SLOTS.length);
  const cutouts = await loadPhotos(picked, async (it) => (await loadCutout(it.cutoutUrl)) as never);
  const usable = picked
    .map((item, k) => ({ item, c: cutouts[k] as unknown as Cutout | null, caption: brief?.captions[order[k]] ?? "" }))
    .filter((x): x is { item: (typeof picked)[number]; c: Cutout; caption: string } => !!x.c)
    .map((x) => ({ ...x, category: x.item.category, name: x.item.name }));

  // background and title
  doc.setFillColor(CREAM);
  doc.rect(0, 0, W, H, "F");
  doc.setTextColor(INK);
  doc.setFont(font, "bold");
  doc.setFontSize(28);
  doc.text(brief?.title || R.moodTitle, W / 2, 24, { align: "center" });
  doc.setFont(font, "normal");
  doc.setFontSize(11);
  doc.setTextColor(BODY);
  doc.text(brief?.tagline || input.collectionName, W / 2, 32, { align: "center" });

  // assign the products to the slots: hero first, lights up, tables low, the rest around
  const left = usable.map((u, i) => i);
  const hero = left.length ? pickHero(usable) : -1;
  const slotOf = new Map<number, number>();
  const free = new Set(SLOTS.map((_, i) => i));
  const place = (idx: number, prefs: number[]) => {
    const s = prefs.find((p) => free.has(p));
    if (s !== undefined) { free.delete(s); slotOf.set(idx, s); }
  };
  if (hero >= 0) place(hero, [0]);
  const rest = left.filter((i) => i !== hero);
  rest.filter((i) => LIGHT_RE.test(usable[i].category + " " + usable[i].name)).forEach((i) => place(i, [1, 2, 3, 6, 7]));
  rest.filter((i) => !slotOf.has(i) && TABLE_RE.test(usable[i].category + " " + usable[i].name)).forEach((i) => place(i, [6, 7, 4, 5, 2, 3]));
  rest.filter((i) => !slotOf.has(i) && SEAT_RE.test(usable[i].category + " " + usable[i].name)).forEach((i) => place(i, [4, 5, 2, 3, 6, 7]));
  rest.filter((i) => !slotOf.has(i)).forEach((i) => place(i, [2, 3, 4, 5, 6, 7, 1]));

  doc.setDrawColor(LINE);
  doc.setLineWidth(0.2);
  usable.forEach((u, i) => {
    const sIdx = slotOf.get(i);
    if (sIdx === undefined) return;
    const s = SLOTS[sIdx];
    const p = contain(u.c.w, u.c.h, s.x, s.y, s.w, s.h, 0);
    doc.addImage(u.c.data, "PNG", p.x, p.y, p.w, p.h);
    // caption with a leader line, the way a styled board labels its pieces
    const text = (u.caption || u.category || u.name).slice(0, 34);
    doc.setFont(font, "normal");
    doc.setFontSize(8);
    doc.setTextColor(BODY);
    if (s.side === "left") {
      const ly = p.y + p.h / 2;
      doc.line(p.x - 14, ly, p.x - 2, ly);
      doc.text(text, p.x - 15, ly - 1.2, { align: "right" });
    } else if (s.side === "right") {
      const ly = p.y + p.h / 2;
      doc.line(p.x + p.w + 2, ly, p.x + p.w + 14, ly);
      doc.text(text, p.x + p.w + 15, ly - 1.2);
    } else {
      doc.text(text, p.x + p.w / 2, p.y + p.h + 5, { align: "center" });
    }
  });

  // palette from the products (distinct colours), small circles bottom left
  const colours: [number, number, number][] = [];
  for (const u of usable) {
    const c = u.c.color;
    if (c && !colours.some((o) => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) + Math.abs(o[2] - c[2]) < 60)) colours.push(c);
  }
  colours.slice(0, 6).forEach((c, i) => {
    doc.setFillColor(c[0], c[1], c[2]);
    doc.setDrawColor(LINE);
    doc.circle(18 + i * 8, H - 12, 3, "FD");
  });
  // closing line
  const quote = brief?.quote ?? "";
  doc.setFont(font, "normal");
  doc.setFontSize(10);
  doc.setTextColor(SECONDARY);
  if (quote) doc.text(quote, W / 2, H - 12, { align: "center" });
  doc.setFontSize(8);
  doc.text("simetria.lt", W - 14, H - 12, { align: "right" });
  return { doc, file: richFileName(input.collectionName, "moodboard") };
}
