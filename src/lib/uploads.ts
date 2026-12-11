import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomBytes } from "crypto";
import { put } from "@vercel/blob";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

/**
 * Saves an uploaded image and returns its public URL.
 * On Vercel (BLOB_READ_WRITE_TOKEN set) the file goes to Vercel Blob storage;
 * locally it is written under public/uploads.
 */
export async function saveImage(file: File): Promise<string> {
  if (!ALLOWED.has(file.type)) {
    throw new Error(`Nepalaikomas failo tipas: ${file.type || "nežinomas"}`);
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Failas per didelis (maks. 8 MB)");
  }
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}${EXT[file.type]}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${name}`, file, { access: "public", contentType: file.type });
    return blob.url;
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), buffer);
  return `/uploads/${name}`;
}

/** Saves a quotation PDF (Vercel Blob on Vercel, public/uploads locally) and returns its URL. */
export async function savePdf(bytes: Buffer, baseName: string): Promise<string> {
  const safe = baseName.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "enquiry";
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}-${safe}.pdf`;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`enquiries/${name}`, bytes, { access: "public", contentType: "application/pdf" });
    return blob.url;
  }
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return `/uploads/${name}`;
}
