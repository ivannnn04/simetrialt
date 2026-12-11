"use server";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { currentCustomer } from "@/lib/customer-auth";
import { getLocale } from "@/i18n/server";

export type MoodboardBrief = { title: string; tagline: string; quote: string; captions: string[] };

const Brief = z.object({
  title: z.string().describe("The moodboard title, 1-3 words"),
  tagline: z.string().describe("A line under the title, at most 6 words"),
  quote: z.string().describe("One short closing line about the mood, at most 10 words"),
  captions: z.array(z.string()).describe("For each product, in the given order, its styling role in 1-3 words, e.g. 'Statement light'"),
});

/**
 * Art direction for the "Moodboard" PDF: a title, a tagline, a closing line and a short styling role for each product,
 * written by an AI stylist in the visitor's language. It is a paid call, so it is only made for signed-in customers and
 * for a handful of products; without a key, a customer or a result the PDF uses plain captions (null here).
 */
export async function getMoodboardBrief(items: { name: string; brand: string; category: string }[], projectName: string): Promise<MoodboardBrief | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!(await currentCustomer())) return null;
  const list = items.slice(0, 10).map((i) => ({ name: String(i.name).slice(0, 80), brand: String(i.brand).slice(0, 40), category: String(i.category).slice(0, 40) }));
  if (list.length < 2) return null;
  const language = (await getLocale()) === "lt" ? "Lithuanian" : "English";
  try {
    const response = await new Anthropic().messages.parse({
      model: "claude-haiku-5-5",
      max_tokens: 800,
      output_config: { effort: "low", format: zodOutputFormat(Brief) },
      system:
        "You are an interior stylist at Simetria, a furniture and lighting showroom in Vilnius. From the products of a client's project " +
        `write the copy for a one-page moodboard, in ${language}. Be concrete and calm, no superlatives, never invent product facts or prices. ` +
        "Return exactly one caption per product, in the same order.",
      messages: [{ role: "user", content: `Project: ${String(projectName).slice(0, 80)}\nProducts:\n${list.map((p, i) => `${i + 1}. ${p.name} (${p.brand}, ${p.category})`).join("\n")}` }],
    });
    const out = response.parsed_output;
    if (!out || out.captions.length !== list.length) return null;
    return { title: out.title.slice(0, 40), tagline: out.tagline.slice(0, 60), quote: out.quote.slice(0, 90), captions: out.captions.map((c) => c.slice(0, 32)) };
  } catch (e) {
    console.error("moodboard brief failed", e);
    return null;
  }
}
