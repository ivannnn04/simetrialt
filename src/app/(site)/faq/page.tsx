import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/Header";
import { PageHero } from "@/components/site/Sections";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.faq.meta.title, description: t.faq.meta.description };
}

/** Footer "Company / FAQ": questions and answers as an accordion (native <details>), with FAQPage markup for search engines. */
export default async function FaqPage() {
  const t = await getT();
  const f = t.faq;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: f.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
  return (
    <section className="flex w-full flex-col gap-16 bg-cream pb-[120px] lg:gap-[100px]">
      <SiteHeader variant="solid" />
      <PageHero
        crumbs={[{ label: t.contactPage.home, href: "/" }, { label: f.crumb }]}
        title={f.title}
        text={f.text}
        button={{ label: f.contactCta, href: "/contact" }}
      />
      <div className="mx-auto w-full max-w-[1440px] px-4 md:px-10">
        <ul className="border-t border-line">
          {f.items.map((item) => (
            <li key={item.q} className="border-b border-line">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-[20px] font-medium leading-[1.2] tracking-[-0.04em] text-ink transition-colors hover:text-accent md:text-[26px] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden className="relative size-5 shrink-0">
                    <span className="absolute left-0 top-1/2 h-px w-5 -translate-y-1/2 bg-current" />
                    <span className="absolute left-1/2 top-0 h-5 w-px -translate-x-1/2 bg-current transition-transform duration-300 group-open:scale-y-0" />
                  </span>
                </summary>
                <p className="max-w-[760px] pb-8 text-[16px] leading-[1.4] tracking-[-0.04em] text-body">{item.a}</p>
              </details>
            </li>
          ))}
        </ul>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </section>
  );
}
