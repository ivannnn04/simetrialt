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
