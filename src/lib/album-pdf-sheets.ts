import { jsPDF } from "jspdf";
import { LOGO_PNG_SIZE } from "@/data/logo-png";
import { BODY, CREAM, INK, LIGHT, LINE, SECONDARY, eur, logoPng, registerFont, type AlbumPdfLabels } from "@/lib/album-pdf";
import { contain, loadPhoto, loadPhotos, type PdfGroup, type PdfItem } from "@/lib/album-pdf-kit";

export type RichPdfInput = {
  collectionName: string;
  reference: string;
  customer?: { name: string; email: string; phone?: string } | null;
  groups: PdfGroup[];
  note?: string;
  labels: AlbumPdfLabels;
};

const fileName = (name: string, kind: string) => {
  const slug = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `simetria-${slug || "collection"}-${kind}.pdf`;
};
export { fileName as richFileName };

/**
 * "Product sheets": one A4 page per product — the product on a plain background next to the product in a room, its
 * dimensions, materials and specifications, an active link to the product page, quantity and price, and the comment
 * written in the album (by the client, the architect or our team).
 */
export async function buildSheetsPdf(input: RichPdfInput): Promise<{ doc: jsPDF; file: string }> {
  const L = input.labels;
  const R = L.rich;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const font = await registerFont(doc);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 18;
  const flat = input.groups.flatMap((g) => g.items.map((item) => ({ item, section: g.name })));
  const logo = await logoPng(INK).catch(() => null);
  const BOX_W = (W - 2 * M - 6) / 2;
  const BOX_H = 84;
  // photos first (a few at a time), so the pages are written in one pass
  const cutouts = await loadPhotos(flat, (f) => loadPhoto(f.item.cutoutUrl, 900));
  const interiors = await loadPhotos(flat, (f) => loadPhoto(f.item.interiorUrl, 1000, BOX_W / BOX_H));

  flat.forEach(({ item, section }, idx) => {
    if (idx > 0) doc.addPage();
    // header
    if (logo) doc.addImage(logo, "PNG", M, 11, 28, (28 * LOGO_PNG_SIZE.height) / LOGO_PNG_SIZE.width);
    doc.setFont(font, "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(SECONDARY);
    doc.text(input.collectionName, W - M, 15, { align: "right" });
    doc.setDrawColor(LINE);
    doc.line(M, 22, W - M, 22);

    // title block
    let y = 31;
    if (section) {
      doc.setFontSize(8.5);
      doc.setTextColor(SECONDARY);
      doc.text(section.toUpperCase(), M, y);
      y += 6;
    }
    doc.setFont(font, "bold");
    doc.setFontSize(20);
    doc.setTextColor(INK);
    const titleLines = doc.splitTextToSize(item.name, W - 2 * M).slice(0, 2);
    doc.text(titleLines, M, y + 6);
    y += 6 + titleLines.length * 8;
    doc.setFont(font, "normal");
    doc.setFontSize(10);
    doc.setTextColor(BODY);
    doc.text([item.brand, item.category, item.sku].filter(Boolean).join("  ·  "), M, y + 1);
    y += 9;

    // photos: product on a plain background | product in a room
    const cut = cutouts[idx];
    const room = interiors[idx];
    const placeholder = (x: number, w: number) => {
      doc.setFillColor(LIGHT);
      doc.rect(x, y, w, BOX_H, "F");
      doc.setFontSize(9);
      doc.setTextColor(SECONDARY);
      doc.text(R.noPhoto, x + w / 2, y + BOX_H / 2, { align: "center" });
    };
    const drawCutout = (x: number, w: number) => {
      doc.setFillColor(LIGHT);
      doc.rect(x, y, w, BOX_H, "F");
      if (!cut) return placeholder(x, w);
      const p = contain(cut.w, cut.h, x, y, w, BOX_H, 6);
      doc.addImage(cut.data, "JPEG", p.x, p.y, p.w, p.h);
    };
    if (cut && room) {
      drawCutout(M, BOX_W);
      doc.addImage(room.data, "JPEG", M + BOX_W + 6, y, BOX_W, BOX_H);
    } else if (room) {
      doc.addImage(room.data, "JPEG", M, y, W - 2 * M, BOX_H + 6);
    } else {
      drawCutout(M, W - 2 * M);
    }
    y += BOX_H + 12;

    // facts (left) and description (right)
    const colW = (W - 2 * M - 8) / 2;
    const fact = (label: string, value: string, x: number, yy: number, w: number): number => {
      if (!value) return yy;
      doc.setFont(font, "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(SECONDARY);
      doc.text(label.toUpperCase(), x, yy);
      doc.setFont(font, "normal");
      doc.setFontSize(10);
      doc.setTextColor(INK);
      const lines = doc.splitTextToSize(value, w).slice(0, 4);
      doc.text(lines, x, yy + 5);
      return yy + 5 + lines.length * 4.6 + 4;
    };
    let ly = y;
    ly = fact(R.dimensions, item.dimensions, M, ly, colW);
    ly = fact(R.materials, item.materials, M, ly, colW);
    for (const s of item.specs.slice(0, 3)) ly = fact(s.title, s.body, M, ly, colW);
    let ry = y;
    if (item.description) {
      doc.setFont(font, "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(BODY);
      const lines = doc.splitTextToSize(item.description, colW).slice(0, 13);
      doc.text(lines, M + colW + 8, ry + 1);
      ry += lines.length * 4.4 + 4;
    }
    // active link to the product page
    if (item.url) {
      doc.setFont(font, "bold");
      doc.setFontSize(10);
      doc.setTextColor(INK);
      const label = `${L.productLink}  →`;
      const ty = Math.max(ry, 0) + 3;
      doc.text(label, M + colW + 8, ty);
      const tw = doc.getTextWidth(label);
      doc.setDrawColor(INK);
      doc.line(M + colW + 8, ty + 1, M + colW + 8 + tw, ty + 1);
      doc.link(M + colW + 8, ty - 4, tw, 6, { url: item.url });
    }

    // comment from the album
    const bottomY = H - 38;
    const comment = item.note.trim();
    if (comment) {
      const lines = doc.splitTextToSize(comment, W - 2 * M - 10).slice(0, 5);
      const boxH = 12 + lines.length * 4.6;
      const cy = bottomY - boxH - 4;
      doc.setFillColor(CREAM);
      doc.rect(M, cy, W - 2 * M, boxH, "F");
      doc.setFont(font, "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(SECONDARY);
      doc.text(R.comment.toUpperCase(), M + 5, cy + 6);
      doc.setFont(font, "normal");
      doc.setFontSize(10);
      doc.setTextColor(INK);
      doc.text(lines, M + 5, cy + 12);
    }

    // quantity and price
    doc.setDrawColor(LINE);
    doc.line(M, bottomY, W - M, bottomY);
    const cols: [string, string][] = [
      [R.quantity, String(item.quantity)],
      [R.unitPrice, item.unitCents ? eur(item.unitCents) : "—"],
      [R.amount, item.unitCents ? eur(item.unitCents * item.quantity) : "—"],
    ];
    const cw = (W - 2 * M) / 3;
    cols.forEach(([k, v], i) => {
      doc.setFont(font, "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(SECONDARY);
      doc.text(k.toUpperCase(), M + i * cw, bottomY + 8);
      doc.setFont(font, "bold");
      doc.setFontSize(13);
      doc.setTextColor(INK);
      doc.text(v, M + i * cw, bottomY + 16);
    });
  });

  const total = flat.reduce((s, f) => s + f.item.unitCents * f.item.quantity, 0);
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont(font, "normal");
    doc.setFontSize(8);
    doc.setTextColor(SECONDARY);
    doc.text(`© ${new Date().getFullYear()} Simetria  ·  ${L.page(p, pages)}`, W / 2, H - 10, { align: "center" });
    if (p === pages && total) doc.text(`${L.total}: ${L.from} ${eur(total)}`, W - M, H - 10, { align: "right" });
  }
  return { doc, file: fileName(input.collectionName, "sheets") };
}

export type { PdfItem };
