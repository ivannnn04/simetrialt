import { jsPDF } from "jspdf";
import { BODY, INK, LINE, SECONDARY, registerFont } from "@/lib/album-pdf";
import { contain, loadPhotos, loadProductTile, type Tile } from "@/lib/album-pdf-kit";
import { richFileName, type RichPdfInput } from "@/lib/album-pdf-sheets";
import type { MoodboardBrief } from "@/actions/moodboard-brief";

const LIGHT_RE = /light|lamp|pendant|chandelier|sconce|šviest|apšviet|lempa|sietyn|žibint/i;
const SEAT_RE = /sofa|sofos|couch|bed|lova|lovos|armchair|fotel|chair|kėd|seat|lounge|ottoman|pufas/i;

/** The product that carries the composition: a wide seat or a bed, else the largest, never a light. */
function pickHero(tiles: { category: string; name: string; t: Tile }[]): number {
  let best = 0, score = -9;
  tiles.forEach((it, i) => {
    const s = (SEAT_RE.test(`${it.category} ${it.name}`) ? 3 : 0) + (LIGHT_RE.test(`${it.category} ${it.name}`) ? -2 : 0) + Math.min(2, it.t.w / it.t.h);
    if (s > score) { score = s; best = i; }
  });
  return best;
}

/**
 * "Moodboard": one A4 page on white — the album's products (their photos levelled to white and trimmed, so they melt into the
 * page) arranged as a hero piece beside a grid of the others, each with a short caption, under a title and tagline, with a colour
 * palette taken from the products and a closing line. The words come from an AI stylist when available, otherwise they are
 * the product names.
 */
export async function buildMoodPdf(input: RichPdfInput, brief: MoodboardBrief | null, order: number[]): Promise<{ doc: jsPDF; file: string }> {
  const L = input.labels;
  const R = L.rich;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const font = await registerFont(doc);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const all = input.groups.flatMap((g) => g.items);
  const picked = order.map((i) => ({ i, item: all[i] })).filter((x) => x.item).slice(0, 8);
  const tiles = await loadPhotos(picked, async (x) => (await loadProductTile(x.item.cutoutUrl)) as never);
  const usable = picked
    .map((x, k) => ({ item: x.item, t: tiles[k] as unknown as Tile | null, caption: brief?.captions[x.i] ?? "", category: x.item.category, name: x.item.name }))
    .filter((x): x is { item: (typeof picked)[number]["item"]; t: Tile; caption: string; category: string; name: string } => !!x.t);

  // title
  doc.setTextColor(INK);
  doc.setFont(font, "bold");
  doc.setFontSize(26);
  doc.text(brief?.title || R.moodTitle, W / 2, 22, { align: "center" });
  doc.setFont(font, "normal");
  doc.setFontSize(11);
  doc.setTextColor(BODY);
  doc.text(brief?.tagline || input.collectionName, W / 2, 30, { align: "center" });

  // layout: the hero on the left, the other products in an even grid on the right (a lone product takes the page)
  const M = 16, top = 40, bottom = H - 24;
  const areaH = bottom - top;
  const cells: { x: number; y: number; w: number; h: number }[] = [];
  const hero = usable.length ? pickHero(usable) : -1;
  const order2 = usable.map((_, i) => i).filter((i) => i !== hero);
  if (hero >= 0) {
    const heroW = usable.length === 1 ? W - 2 * M : (W - 2 * M) * 0.46;
    cells[hero] = { x: M, y: top, w: heroW, h: areaH };
    const others = order2.length;
    if (others) {
      const gx = M + heroW + 6;
      const gw = W - M - gx;
      const cols = others <= 1 ? 1 : others <= 4 ? 2 : 3;
      const rows = Math.ceil(others / cols);
      const cw = (gw - (cols - 1) * 4) / cols, ch = (areaH - (rows - 1) * 4) / rows;
      order2.forEach((idx, k) => {
        const row = Math.floor(k / cols);
        const inRow = Math.min(cols, others - row * cols);
        const shift = ((cols - inRow) * (cw + 4)) / 2; // an incomplete last row is centred
        cells[idx] = { x: gx + shift + (k % cols) * (cw + 4), y: top + row * (ch + 4), w: cw, h: ch };
      });
    }
  }
  usable.forEach((u, i) => {
    const c = cells[i];
    if (!c) return;
    const label = (u.caption || u.name).trim();
    const sub = u.caption ? u.name : u.item.brand;
    const textH = 11;
    const p = contain(u.t.w, u.t.h, c.x, c.y, c.w, c.h - textH, 2);
    doc.addImage(u.t.data, "JPEG", p.x, p.y, p.w, p.h);
    doc.setFont(font, "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(INK);
    doc.text(doc.splitTextToSize(label, c.w)[0] ?? "", c.x + c.w / 2, c.y + c.h - 6, { align: "center" });
    doc.setFont(font, "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(SECONDARY);
    doc.text(doc.splitTextToSize(sub, c.w)[0] ?? "", c.x + c.w / 2, c.y + c.h - 1.8, { align: "center" });
  });

  // palette from the products (distinct colours)
  const colours: [number, number, number][] = [];
  for (const u of usable) {
    const c = u.t.color;
    if (c && !colours.some((o) => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) + Math.abs(o[2] - c[2]) < 70)) colours.push(c);
  }
  doc.setDrawColor(LINE);
  colours.slice(0, 6).forEach((c, i) => {
    doc.setFillColor(c[0], c[1], c[2]);
    doc.circle(M + 3 + i * 8, H - 11, 3, "FD");
  });
  const quote = brief?.quote ?? "";
  doc.setFont(font, "normal");
  doc.setFontSize(10);
  doc.setTextColor(SECONDARY);
  if (quote) doc.text(quote, W / 2, H - 10, { align: "center" });
  doc.setFontSize(8);
  doc.text("simetria.lt", W - M, H - 10, { align: "right" });
  return { doc, file: richFileName(input.collectionName, "moodboard") };
}
