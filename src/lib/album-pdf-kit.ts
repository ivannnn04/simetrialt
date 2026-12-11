/** Helpers shared by the rich album PDFs (product sheets and presentation): photos, text fitting. */

/** `nw` × `nh` is the size of the original photo (the data may be scaled down): it tells how sharp a print can be. */
export type LoadedPhoto = { data: string; w: number; h: number; nw: number; nh: number };

/**
 * Loads a photo (the storage allows cross-origin reads) and returns it as a JPEG data URL, scaled down to `maxPx` on the
 * longer side. With `aspect` (width / height) it is cropped to that shape around its centre ("cover"); without it the whole
 * photo is kept. Transparent areas become white. Null when the photo cannot be read.
 */
export async function loadPhoto(url: string | null | undefined, maxPx = 900, aspect?: number): Promise<LoadedPhoto | null> {
  if (!url) return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("photo not readable"));
      el.src = url;
    });
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
    if (aspect && sw && sh) {
      const have = sw / sh;
      if (have > aspect) {
        sw = Math.round(sh * aspect);
        sx = Math.round((img.naturalWidth - sw) / 2);
      } else {
        sh = Math.round(sw / aspect);
        sy = Math.round((img.naturalHeight - sh) / 2);
      }
    }
    const scale = Math.min(1, maxPx / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return { data: canvas.toDataURL("image/jpeg", 0.82), w, h, nw: sw, nh: sh };
  } catch {
    return null;
  }
}

/** Loads many photos with a small number in flight at a time. */
export async function loadPhotos<T>(items: T[], load: (item: T) => Promise<LoadedPhoto | null>, concurrency = 6): Promise<(LoadedPhoto | null)[]> {
  const out: (LoadedPhoto | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await load(items[i]);
      }
    })
  );
  return out;
}

/** Fits a photo of w × h into a box without cropping and centres it: x, y, width, height of the placed photo. */
export function contain(w: number, h: number, bx: number, by: number, bw: number, bh: number, pad = 0) {
  const aw = bw - 2 * pad, ah = bh - 2 * pad;
  const r = Math.min(aw / w, ah / h);
  const pw = w * r, ph = h * r;
  return { x: bx + (bw - pw) / 2, y: by + (bh - ph) / 2, w: pw, h: ph };
}

/** One piece of an album product with everything the rich PDFs print. */
export type PdfItem = {
  name: string;
  brand: string;
  category: string;
  sku: string;
  url: string;
  quantity: number;
  unitCents: number;
  note: string;
  dimensions: string;
  materials: string;
  specs: { title: string; body: string }[];
  description: string;
  cutoutUrl: string | null;
  interiorUrl: string | null;
};

export type PdfGroup = { name: string; note: string; items: PdfItem[] };

export type Cutout = { data: string; w: number; h: number; color: [number, number, number] | null };

/**
 * A product photo on a plain background turned into a transparent PNG: the background is found from the border of the
 * picture and removed by flood-fill (so white parts inside the product stay), the result is cropped to the product.
 * `color` is the product's average colour, for the palette. Null when the photo cannot be read or no product is found.
 */
export async function loadCutout(url: string | null | undefined, maxPx = 520): Promise<Cutout | null> {
  if (!url) return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("photo not readable"));
      el.src = url;
    });
    const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(2, Math.round(img.naturalWidth * scale));
    const h = Math.max(2, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const im = ctx.getImageData(0, 0, w, h);
    const d = im.data;
    const at = (x: number, y: number) => (y * w + x) * 4;
    // background colour = median of the border pixels
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    const take = (x: number, y: number) => {
      const i = at(x, y);
      rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
    };
    for (let x = 0; x < w; x++) { take(x, 0); take(x, h - 1); }
    for (let y = 0; y < h; y++) { take(0, y); take(w - 1, y); }
    const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
    const bg: [number, number, number] = [med(rs), med(gs), med(bs)];
    const dist = (i: number, r: number, g: number, b: number) => Math.max(Math.abs(d[i] - r), Math.abs(d[i + 1] - g), Math.abs(d[i + 2] - b));
    const removed = new Uint8Array(w * h);
    const stack: number[] = [];
    const push = (x: number, y: number, from: number) => {
      const p = y * w + x;
      if (removed[p]) return;
      const i = p * 4;
      // follows a flat or softly graded background: close to the neighbour it came from, and not far from the border colour
      if (dist(i, d[from], d[from + 1], d[from + 2]) <= 9 && dist(i, bg[0], bg[1], bg[2]) <= 70) {
        removed[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < w; x++) { for (const y of [0, h - 1]) { const i = at(x, y); if (dist(i, bg[0], bg[1], bg[2]) <= 70 && !removed[y * w + x]) { removed[y * w + x] = 1; stack.push(y * w + x); } } }
    for (let y = 0; y < h; y++) { for (const x of [0, w - 1]) { const i = at(x, y); if (dist(i, bg[0], bg[1], bg[2]) <= 70 && !removed[y * w + x]) { removed[y * w + x] = 1; stack.push(y * w + x); } } }
    while (stack.length) {
      const p = stack.pop() as number;
      const x = p % w, y = (p - x) / w, from = p * 4;
      if (x > 0) push(x - 1, y, from);
      if (x < w - 1) push(x + 1, y, from);
      if (y > 0) push(x, y - 1, from);
      if (y < h - 1) push(x, y + 1, from);
    }
    // alpha: removed = transparent; the first ring of the product next to the background is feathered by its closeness to it
    let minX = w, minY = h, maxX = -1, maxY = -1, count = 0, sr = 0, sg = 0, sb = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x, i = p * 4;
        if (removed[p]) { d[i + 3] = 0; continue; }
        const edge = (x > 0 && removed[p - 1]) || (x < w - 1 && removed[p + 1]) || (y > 0 && removed[p - w]) || (y < h - 1 && removed[p + w]);
        if (edge) d[i + 3] = Math.round(Math.min(1, Math.max(0.35, (dist(i, bg[0], bg[1], bg[2]) - 6) / 36)) * 255);
        if (d[i + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          count += 1;
          sr += d[i]; sg += d[i + 1]; sb += d[i + 2];
        }
      }
    }
    if (count < w * h * 0.01 || maxX <= minX || maxY <= minY) return null;
    ctx.putImageData(im, 0, 0);
    const cw = maxX - minX + 1, ch = maxY - minY + 1;
    const out = document.createElement("canvas");
    out.width = cw;
    out.height = ch;
    out.getContext("2d")?.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
    return { data: out.toDataURL("image/png"), w: cw, h: ch, color: [Math.round(sr / count), Math.round(sg / count), Math.round(sb / count)] };
  } catch {
    return null;
  }
}
