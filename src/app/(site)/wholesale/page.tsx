import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/Header";
import { PageHero } from "@/components/site/Sections";
import { MailIcon } from "@/components/ui/Icons";
import Link from "@/components/ui/Link";
import { getT } from "@/i18n/server";

export const dynamic = "force-dynamic";

const WHOLESALE_EMAIL = "order@simetria.lt";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.wholesale.meta.title, description: t.wholesale.meta.description };
}

/** Footer "Company / Wholesale partners": the wholesale contact and a link to the brands we represent. */
export default async function WholesalePage() {
  const t = await getT();
  const w = t.wholesale;
  return (
    <section className="flex w-full flex-col gap-16 bg-cream pb-[120px] lg:gap-[100px]">
      <SiteHeader variant="solid" />
      <PageHero
        crumbs={[{ label: t.contactPage.home, href: "/" }, { label: w.crumb }]}
        title={w.title}
        text={w.text}
        button={{ label: w.brandsCta, href: "/brands" }}
      >
        <Link href={`mailto:${WHOLESALE_EMAIL}`} className="group flex w-fit items-center gap-[10px] py-2">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line text-brand transition-[background-color,border-color,color] duration-500 ease-out group-hover:border-dark group-hover:bg-dark group-hover:text-white">
            <MailIcon />
          </span>
          <span className="flex flex-col gap-1 leading-none">
            <span className="text-[12px] tracking-[-0.04em] text-secondary">{w.emailLabel}</span>
            <span className="text-[16px] font-semibold tracking-[-0.04em] text-ink transition-colors duration-500 ease-out group-hover:text-accent">{WHOLESALE_EMAIL}</span>
          </span>
        </Link>
      </PageHero>
    </section>
  );
}
