import { db } from "@/lib/db";
import { swatchImageKey } from "@/lib/swatches";

/** Swatch image of a brand's colour / material card (see lib/swatches.ts). Cached for a year: a new set gets a new ?v=. */
export async function GET(_req: Request, { params }: { params: Promise<{ brand: string; n: string }> }) {
  const { brand, n } = await params;
  if (!/^[a-z0-9-]+$/.test(brand) || !/^\d{1,4}$/.test(n)) return new Response("Not found", { status: 404 });
  const row = await db.setting.findUnique({ where: { key: swatchImageKey(brand, Number(n)) } });
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.value, "base64")), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
