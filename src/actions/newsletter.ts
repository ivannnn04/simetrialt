"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getT } from "@/i18n/server";

/**
 * Newsletter sign-up from the pop-up: the address becomes a CRM lead with source "newsletter" (one per address), so the
 * team sees it in the admin and can export it. No notification e-mail: these are not enquiries.
 */
export async function subscribeNewsletter(_prev: { ok?: true; error?: string } | undefined, formData: FormData): Promise<{ ok?: true; error?: string }> {
  const t = (await getT()).newsletter;
  // honeypot: bots fill it, people do not see it
  if (String(formData.get("website") ?? "")) return { ok: true };
  const parsed = z.string().trim().toLowerCase().email().max(200).safeParse(String(formData.get("email") ?? ""));
  if (!parsed.success) return { error: t.emailInvalid };
  if (formData.get("consent") !== "on") return { error: t.consentRequired };
  try {
    const email = parsed.data;
    const exists = await db.lead.findFirst({ where: { source: "newsletter", email }, select: { id: true } });
    if (!exists) {
      await db.lead.create({ data: { name: email, email, source: "newsletter", message: "Naujienlaiškio prenumerata" } });
    }
    return { ok: true };
  } catch (e) {
    console.error("newsletter sign-up failed", e);
    return { error: t.failed };
  }
}
