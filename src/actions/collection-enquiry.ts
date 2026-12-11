"use server";

import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/customer-auth";
import { emailNewLead } from "@/lib/notifications";
import { enqueue, runSync, wantsPush } from "@/lib/scoro/sync";
import { formatPrice } from "@/lib/slug";
import { savePdf } from "@/lib/uploads";

const Input = z.object({
  collectionName: z.string().max(200),
  /** contact details are required: the team calls back and replies by e-mail */
  email: z.string().trim().email().max(200),
  phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,}$/).max(40),
  /** the quotation PDF built in the browser (base64, no data-URL prefix) */
  pdfBase64: z.string().max(12_000_000).optional(),
  /** general notes about the project */
  note: z.string().max(5000).optional(),
  /** the album's sections in order (rooms, floors…) */
  sections: z
    .array(z.object({ id: z.string().max(100), name: z.string().max(200), note: z.string().max(5000) }))
    .max(50)
    .optional(),
  items: z
    .array(
      z.object({
        productId: z.string().max(100),
        quantity: z.number().int().min(1).max(9999),
        note: z.string().max(1000),
        sectionId: z.string().max(100).nullish(),
      })
    )
    .min(1)
    .max(300),
});

/** A note as "> " lines (blank lines kept), so it never looks like a product line to parseLeadLines. */
const quote = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split("\n")
    .map((l) => (l.trim() ? `> ${l.trimEnd()}` : ">"));
/** Section names go on one "=== name ===" line. */
const heading = (name: string) => `=== ${name.replace(/\s+/g, " ").replace(/=+/g, "=").trim() || "—"} ===`;

/**
 * "Send as enquiry" on a collection: the signed-in client's products, quantities and notes become one
 * CRM inquiry (prices taken from the catalogue, not from the browser). The team sees it in the admin
 * notifications and gets it by e-mail.
 */
export async function sendCollectionEnquiry(input: z.infer<typeof Input>): Promise<{ ok?: true; error?: "login" | "empty" | "contact" | "failed" }> {
  const customer = await currentCustomer();
  if (!customer) return { error: "login" };
  const parsed = Input.safeParse(input);
  if (!parsed.success) {
    const contact = parsed.error.issues.some((i) => i.path[0] === "email" || i.path[0] === "phone");
    return { error: contact ? "contact" : "empty" };
  }
  const { collectionName, items, note = "", sections = [], email, phone, pdfBase64 } = parsed.data;
  const base = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")).replace(/\/$/, "");
  try {
    const products = await db.product.findMany({ where: { id: { in: items.map((i) => i.productId) } } });
    const byId = new Map(products.map((p) => [p.id, p]));
    const lines = items.filter((i) => byId.has(i.productId));
    if (!lines.length) return { error: "empty" };
    let total = 0;
    let n = 0;
    const productLines = (list: typeof lines) =>
      list.map((i) => {
        const p = byId.get(i.productId)!;
        const unit = p.salePriceCents != null && p.salePriceCents < p.priceCents ? p.salePriceCents : p.priceCents;
        total += unit * i.quantity;
        n += 1;
        // keep this format: the admin reads the products back from it (lib/lead-items parseLeadLines)
        return [
          `${n}. ${p.name}${p.brand ? ` (${p.brand})` : ""}`,
          `   Kodas: ${p.sku || "—"} · Kiekis: ${i.quantity} · Kaina: ${unit ? formatPrice(unit, p.currency) : "—"}`,
          i.note.trim() ? `   Pastaba: ${i.note.trim().replace(/\s*\n\s*/g, " ")}` : "",
          // after the note on purpose: parseLeadLines reads Kodas and then an optional Pastaba
          `   Nuoroda: ${base}/catalogue/${p.slug}`,
        ]
          .filter(Boolean)
          .join("\n");
      });
    // Products by section ("=== name ===" heading and its "> " note), unsorted ones last.
    const known = new Set(sections.map((s) => s.id));
    const text: string[] = [];
    if (sections.length) {
      for (const s of sections) {
        const own = lines.filter((i) => i.sectionId === s.id);
        text.push(heading(s.name), ...(s.note.trim() ? quote(s.note) : []), "", ...productLines(own), ...(own.length ? [""] : []));
      }
      const rest = lines.filter((i) => !i.sectionId || !known.has(i.sectionId));
      if (rest.length) text.push(heading("Be skyriaus"), "", ...productLines(rest), "");
      while (text.length && text[text.length - 1] === "") text.pop();
    } else {
      text.push(...productLines(lines));
    }
    let pdfUrl = "";
    if (pdfBase64) {
      try {
        const bytes = Buffer.from(pdfBase64, "base64");
        if (bytes.length > 100 && bytes.subarray(0, 4).toString() === "%PDF") pdfUrl = await savePdf(bytes, collectionName || "enquiry");
      } catch (e) {
        console.error("enquiry pdf save failed", e);
      }
    }
    const units = lines.reduce((s, i) => s + i.quantity, 0);
    const message = [
      `Kolekcija „${collectionName || "Be pavadinimo"}“ – ${lines.length} produkt., ${units} vnt.`,
      ...(pdfUrl ? [`Užklausos PDF: ${pdfUrl.startsWith("http") ? pdfUrl : `${base}${pdfUrl}`}`] : []),
      "",
      ...(note.trim() ? ["Bendros pastabos:", ...quote(note), ""] : []),
      ...text,
      "",
      `Orientacinė suma: ${formatPrice(total, products[0]?.currency ?? "EUR")}`,
    ].join("\n");
    const lead = await db.lead.create({
      data: {
        name: customer.name,
        email,
        phone,
        company: customer.company,
        message,
        source: "website",
        productSku: lines.length === 1 ? byId.get(lines[0].productId)!.sku : null,
      },
    });
    after(() => emailNewLead(lead.id).catch((e) => console.error("lead e-mail failed", e)));
    if (await wantsPush("lead").catch(() => false)) {
      await enqueue("lead", lead.id);
      after(() => runSync(20_000).catch(() => undefined));
    }
    return { ok: true };
  } catch (e) {
    console.error("collection enquiry failed", e);
    return { error: "failed" };
  }
}
