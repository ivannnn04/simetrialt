import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { LOGO_PNG_SIZE } from "@/data/logo-png";
import { BODY, CREAM, INK, LIGHT, LINE, SECONDARY, eur, logoPng, registerFont } from "@/lib/album-pdf";
import { contain, loadPhoto, loadPhotos, type LoadedPhoto } from "@/lib/album-pdf-kit";
import { richFileName, type RichPdfInput } from "@/lib/album-pdf-sheets";

/**
 * "Presentation": a landscape A4 deck for the project — a cover with a room photo, an inspiration page of the products
 * in rooms, the selection (numbered products on plain backgrounds) and the shopping list with thumbnails, dimensions,
 * quantities and prices.
 */
export async function buildDeckPdf(input: RichPdfInput): Promise<{ doc: jsPDF; file: string }> {
  const L = input.labels;
  const R = L.rich;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const font = await registerFont(doc);
  const W = doc.internal.pageSize.getWidth(); // 297
  const H = doc.internal.pageSize.getHeight(); // 210
  const M = 16;
  const items = input.groups.flatMap((g) => g.items);
  const logo = await logoPng(INK).catch(() => null);
  const date = new Date().toLocaleDateString(L.locale, { day: "2-digit", month: "long", year: "numeric" });

  // photos
  const cutouts = await loadPhotos(items, (i) => loadPhoto(i.cutoutUrl, 700));
  const roomUrls = [...new Set(items.map((i) => i.interiorUrl).filter((u): u is string => !!u))].slice(0, 14);
  const rooms = await loadPhotos(roomUrls, (u) => loadPhoto(u, 1400));
  // sharpest first: a small photo stretched over a page prints blurry, so it is not used at all
  const dpi = (p: LoadedPhoto, boxW: number, boxH: number) => {
    const scale = Math.max(boxW / p.nw, boxH / p.nh); // mm per original pixel when the photo covers the box
    return 25.4 / scale;
  };
  const MIN_DPI = 110;
  const half = W / 2;
  const coverCandidates = rooms
    .filter((r): r is LoadedPhoto => !!r)
    .map((p) => ({ p, d: dpi(p, half, H) }))
    .filter((c) => c.d >= MIN_DPI)
    .sort((a, b) => b.d - a.d);
  const coverPhoto = coverCandidates[0]?.p ?? null;
  const cw0 = (W - 2 * M - 8) / 3, ch0 = 70;
  const roomPhotos = rooms
    .filter((r): r is LoadedPhoto => !!r && r !== coverPhoto && dpi(r, cw0, ch0) >= 90)
    .sort((a, b) => dpi(b, cw0, ch0) - dpi(a, cw0, ch0))
    .slice(0, 6);

  const running = (title: string) => {
    if (logo) doc.addImage(logo, "PNG", M, 10, 26, (26 * LOGO_PNG_SIZE.height) / LOGO_PNG_SIZE.width);
    doc.setFont(font, "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(SECONDARY);
    doc.text(input.collectionName, W - M, 13, { align: "right" });
    doc.setDrawColor(LINE);
    doc.line(M, 20, W - M, 20);
    doc.setFont(font, "bold");
    doc.setFontSize(16);
    doc.setTextColor(INK);
    doc.text(title, M, 31);
  };

  // ---- cover ----
  if (coverPhoto) {
    // the room photo covers the right half; what spills over to the left is hidden by the cream half drawn next
    const have = coverPhoto.w / coverPhoto.h;
    const pw = have > half / H ? H * have : half;
    const ph = have > half / H ? H : half / have;
    doc.addImage(coverPhoto.data, "JPEG", half + (half - pw) / 2, (H - ph) / 2, pw, ph);
  } else {
    doc.setFillColor(LIGHT);
    doc.rect(half, 0, half, H, "F");
  }
  doc.setFillColor(CREAM);
  doc.rect(0, 0, half, H, "F");
  if (logo) doc.addImage(logo, "PNG", M + 4, 18, 40, (40 * LOGO_PNG_SIZE.height) / LOGO_PNG_SIZE.width);
  doc.setFont(font, "normal");
  doc.setFontSize(10);
  doc.setTextColor(SECONDARY);
  doc.text(R.deckTitle.toUpperCase(), M + 4, 82);
  doc.setFont(font, "bold");
  doc.setFontSize(32);
  doc.setTextColor(INK);
  const nameLines = doc.splitTextToSize(input.collectionName, half - 2 * M - 8).slice(0, 4);
  doc.text(nameLines, M + 4, 96);
  doc.setFont(font, "normal");
  doc.setFontSize(10);
  doc.setTextColor(BODY);
  const meta = [input.customer?.name, input.customer?.email, input.customer?.phone, date, input.reference].filter(Boolean) as string[];
  doc.text(meta, M + 4, 96 + nameLines.length * 13 + 6);

  // ---- inspiration: the products in rooms ----
  if (roomPhotos.length >= 2) {
    doc.addPage();
    running(R.inspiration);
    const cols = 3, gap = 4;
    const cw = (W - 2 * M - gap * (cols - 1)) / cols;
    const top = 38;
    const rowsN = Math.ceil(roomPhotos.length / cols);
    const ch = (H - top - 16 - gap * (rowsN - 1)) / rowsN;
    roomPhotos.forEach((p, i) => {
      const x = M + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      // each photo covers its cell: scale to cover, draw clipped by drawing it fully inside a cell-sized crop
      const have = p.w / p.h, want = cw / ch;
      const dw = have > want ? ch * have : cw;
      const dh = have > want ? ch : cw / have;
      doc.saveGraphicsState();
      doc.rect(x, y, cw, ch, null);
      doc.clip();
      doc.discardPath();
      doc.addImage(p.data, "JPEG", x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
      doc.restoreGraphicsState();
    });
  }

  // ---- selection: numbered products on plain backgrounds ----
  const perPage = 8, cols = 4, gap = 6;
  const cw = (W - 2 * M - gap * (cols - 1)) / cols;
  const ih = 52;
  for (let start = 0; start < items.length; start += perPage) {
    doc.addPage();
    running(R.selection);
    items.slice(start, start + perPage).forEach((item, k) => {
      const i = start + k;
      const x = M + (k % cols) * (cw + gap);
      const y = 38 + Math.floor(k / cols) * (ih + 32);
      doc.setFillColor(LIGHT);
      doc.rect(x, y, cw, ih, "F");
      const c = cutouts[i];
      if (c) {
        const p = contain(c.w, c.h, x, y, cw, ih, 4);
        doc.addImage(c.data, "JPEG", p.x, p.y, p.w, p.h);
      } else {
        doc.setFontSize(8);
        doc.setTextColor(SECONDARY);
        doc.text(R.noPhoto, x + cw / 2, y + ih / 2, { align: "center" });
      }
      doc.setFont(font, "normal");
      doc.setFontSize(8);
      doc.setTextColor(SECONDARY);
      doc.text(`[${String(i + 1).padStart(2, "0")}]`, x, y + ih + 5);
      doc.setFont(font, "bold");
      doc.setFontSize(9);
      doc.setTextColor(INK);
      doc.text(doc.splitTextToSize(item.name, cw).slice(0, 2), x, y + ih + 10);
      doc.setFont(font, "normal");
      doc.setFontSize(8);
      doc.setTextColor(BODY);
      doc.text([item.brand, item.category].filter(Boolean).join("  ·  "), x, y + ih + 19);
    });
  }

  // ---- shopping list ----
  doc.addPage();
  running(R.shoppingList);
  type Cell = string | { content: string; colSpan?: number; styles?: Record<string, unknown> };
  const body: Cell[][] = [];
  const thumb: Record<number, number> = {}; // table row index -> item index
  let n = 0;
  for (const g of input.groups) {
    if (g.name) body.push([{ content: g.name, colSpan: 7, styles: { fontStyle: "bold", fontSize: 10, fillColor: CREAM } }]);
    for (const item of g.items) {
      thumb[body.length] = n;
      body.push([
        String(n + 1),
        "",
        [item.name, [item.brand, item.sku].filter(Boolean).join("  ·  ")].filter(Boolean).join("\n"),
        item.dimensions || "—",
        String(item.quantity),
        item.unitCents ? eur(item.unitCents) : "—",
        item.unitCents ? eur(item.unitCents * item.quantity) : "—",
      ]);
      n += 1;
    }
  }
  autoTable(doc, {
    startY: 36,
    rowPageBreak: "avoid",
    margin: { left: M, right: M, bottom: 16 },
    head: [[...R.columns]],
    body: body as never,
    styles: { font, fontSize: 9, textColor: INK, cellPadding: 2.5, lineColor: LINE, lineWidth: { bottom: 0.2 }, minCellHeight: 17, valign: "middle" },
    headStyles: { fillColor: LIGHT, textColor: INK, fontStyle: "bold", lineWidth: 0, minCellHeight: 8 },
    columnStyles: {
      0: { cellWidth: 11, textColor: SECONDARY },
      1: { cellWidth: 20 },
      3: { cellWidth: 48, fontSize: 8 },
      4: { cellWidth: 18, halign: "right" },
      5: { cellWidth: 28, halign: "right" },
      6: { cellWidth: 28, halign: "right" },
    },
    didDrawCell: (data) => {
      if (data.section !== "body" || data.column.index !== 1) return;
      const idx = thumb[data.row.index];
      const c = idx === undefined ? null : cutouts[idx];
      if (!c) return;
      const p = contain(c.w, c.h, data.cell.x, data.cell.y, data.cell.width, data.cell.height, 1.5);
      doc.addImage(c.data, "JPEG", p.x, p.y, p.w, p.h);
    },
  });
  const after = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  const total = items.reduce((s, i) => s + i.unitCents * i.quantity, 0);
  let y = after + 10;
  if (y > H - 24) {
    doc.addPage();
    y = 24;
  }
  doc.setFont(font, "bold");
  doc.setFontSize(11);
  doc.setTextColor(INK);
  doc.text(`${L.total}: ${L.from} ${eur(total)}`, W - M, y, { align: "right" });
  doc.setFont(font, "normal");
  doc.setFontSize(8);
  doc.setTextColor(SECONDARY);
  doc.text(doc.splitTextToSize(L.footnote, W - 2 * M), M, y + 8);

  const pages = doc.getNumberOfPages();
  for (let p = 2; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont(font, "normal");
    doc.setFontSize(8);
    doc.setTextColor(SECONDARY);
    doc.text(`© ${new Date().getFullYear()} Simetria  ·  ${L.page(p, pages)}`, W / 2, H - 8, { align: "center" });
  }
  return { doc, file: richFileName(input.collectionName, "presentation") };
}
