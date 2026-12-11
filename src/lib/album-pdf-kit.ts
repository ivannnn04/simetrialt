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

export type Tile = { data: string; w: number; h: number; color: [number, number, number] | null };

/**
 * A product photo prepared for a white page: a light studio background (white or soft grey) is levelled to pure white so
 * the photo melts into the page, and the empty margin around the product is trimmed so the product fills its place.
 * `color` is the product's average colour, for the palette. Nothing is cut out of the picture itself, so white and glass
 * products keep their shape. Null when the photo cannot be read.
 */
export async function loadProductTile(url: string | null | undefined, maxPx = 700): Promise<Tile | null> {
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
    // background = median colour of the border; a light one is levelled to white
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    const take = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
    };
    for (let x = 0; x < w; x++) { take(x, 0); take(x, h - 1); }
    for (let y = 0; y < h; y++) { take(0, y); take(w - 1, y); }
    const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
    const bg: [number, number, number] = [med(rs), med(gs), med(bs)];
    if (Math.min(bg[0], bg[1], bg[2]) < 195) return null; // a room scene or a dark backdrop: not a product on a plain background
    const k = [255 / Math.max(1, bg[0]), 255 / Math.max(1, bg[1]), 255 / Math.max(1, bg[2])];
    let minX = w, minY = h, maxX = -1, maxY = -1, n = 0, sr = 0, sg = 0, sb = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        d[i] = Math.min(255, d[i] * k[0]);
        d[i + 1] = Math.min(255, d[i + 1] * k[1]);
        d[i + 2] = Math.min(255, d[i + 2] * k[2]);
        // the product: pixels clearly different from white (soft shadows below the threshold are left out of the box)
        if (Math.min(d[i], d[i + 1], d[i + 2]) < 225) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          n += 1;
          sr += d[i]; sg += d[i + 1]; sb += d[i + 2];
        }
      }
    }
    if (n < w * h * 0.004 || maxX <= minX || maxY <= minY) return null;
    ctx.putImageData(im, 0, 0);
    const padX = Math.round((maxX - minX) * 0.05) + 4, padY = Math.round((maxY - minY) * 0.05) + 4;
    const x0 = Math.max(0, minX - padX), y0 = Math.max(0, minY - padY);
    const x1 = Math.min(w, maxX + padX + 1), y1 = Math.min(h, maxY + padY + 1);
    const out = document.createElement("canvas");
    out.width = x1 - x0;
    out.height = y1 - y0;
    const octx = out.getContext("2d");
    if (!octx) return null;
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return { data: out.toDataURL("image/jpeg", 0.86), w: out.width, h: out.height, color: [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)] };
  } catch {
    return null;
  }
}
