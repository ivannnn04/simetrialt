import { cn } from "@/lib/cn";
import { DotButton } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import type { ProductCardData } from "@/components/catalogue/ProductCard";
import { ProductSlider } from "@/components/catalogue/ProductSlider";
import { Badge } from "@/components/ui/Badge";
import Link from "@/components/ui/Link";
import Image from "next/image";
import { ArrowIcon } from "@/components/ui/Icons";
import { SiteHeader } from "@/components/site/Header";
import { FeatureSlider, type FeatureSlide } from "@/components/home/FeatureSlider";
import { CountUp } from "@/components/ui/CountUp";
import { getT } from "@/i18n/server";

// ---------- Hero (Figma node 4189:40696) ----------

export async function Hero() {
  const t = await getT();
  return (
    <section className="relative w-full">
      <Photo src="/images/home/hero.jpg" className="flex h-[100svh] min-h-[560px] w-full flex-col lg:h-auto lg:min-h-[100svh]">
        {/* darker on phones so the white copy stays readable over the photo */}
        {/* readability: an even dark veil plus a deeper fade towards the bottom where the headline and buttons sit */}
        <div className="absolute inset-0 bg-black/35 lg:bg-black/25" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/45 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_0%,rgba(0,0,0,0.5)_100%)]" />
        <SiteHeader variant="overlay" />
        <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-end gap-10 px-4 pb-8 pt-[100px] md:gap-24 md:px-10 md:pb-10 md:pt-[120px] lg:gap-[280px]">
          <p className="max-w-[417px] text-[16px] leading-[1.3] tracking-[-0.04em] text-white">{t.home.hero.text}</p>
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <DotButton variant="primary" href="/catalogue">{t.home.hero.explore}</DotButton>
              <DotButton variant="ghost-light" dots={false} href="/contact">{t.home.hero.book}</DotButton>
            </div>
            <div className="flex flex-col gap-[15px] lg:items-end lg:text-right">
              <Badge className="text-white">{t.home.hero.badge}</Badge>
              <h1 className="max-w-[824px] text-[34px] font-medium leading-none tracking-[-0.04em] text-white sm:text-[40px] md:text-[64px]">
                {t.home.hero.title.map((line, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {line}
                  </span>
                ))}
              </h1>
            </div>
          </div>
        </div>
      </Photo>
    </section>
  );
}

// ---------- Why architects work with us (Figma node 4188:22472 / 4189:22881) ----------

export function WhySection() {
  return (
    <section className="w-full bg-cream px-4 py-[120px] md:px-10 lg:py-[240px]">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <Badge className="text-ink">Why architects work with us</Badge>
          <h2 className="max-w-[725px] text-[40px] font-medium leading-none tracking-[-0.04em] text-ink md:text-[64px]">
            Everything architects need in a design partner
          </h2>
        </div>
        <DotButton href="#features">Scroll</DotButton>
        <Photo src="/images/home/why.jpg" className="mt-8 h-[434px] w-[334px]">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/50 to-black/70" />
        </Photo>
      </div>
    </section>
  );
}

// ---------- Long-term partnerships (Figma "features", node 4048:30474) ----------

type FeaturesProps = {
  slides: FeatureSlide[];
  image?: string;
};

export function FeaturesSection({ slides, image = "/images/home/features.jpg" }: FeaturesProps) {
  return (
    <section id="features" className="w-full">
      <Photo src={image} className="flex min-h-[100svh] w-full flex-col justify-end">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/50 to-black/70" />
        <div className="relative pt-[200px]">
          <FeatureSlider slides={slides} />
        </div>
      </Photo>
    </section>
  );
}

// ---------- Our product line (Figma "products best", node 4189:23079) ----------

type ProductLineProps = {
  products: ProductCardData[];
  title?: string;
  cta?: { label: string; href: string } | null;
  className?: string;
};

export async function ProductLine({ products, title, cta, className = "pt-[120px]" }: ProductLineProps) {
  const t = await getT();
  const heading = title ?? t.home.productLine.title;
  const action = cta === undefined ? { label: t.home.productLine.cta, href: "/catalogue" } : cta;
  return (
    <section className={cn("w-full bg-cream px-4 md:px-10", className)}>
      <div className="mx-auto flex w-full max-w-[1360px] flex-col items-center gap-10">
        <ProductSlider
          products={products}
          title={<h2 className="text-[36px] font-medium leading-[1.1] tracking-[-0.04em] text-ink md:text-[52px]">{heading}</h2>}
        />
        {action && <DotButton href={action.href}>{action.label}</DotButton>}
      </div>
    </section>
  );
}

// ---------- Catalogue categories (home: "Our products") ----------

const CATEGORY_TILES = [
  { slug: "furniture", image: "/images/home/cat-furniture.webp" },
  { slug: "lighting", image: "/images/home/cat-lighting.webp" },
  { slug: "decor", image: "/images/home/cat-decor.webp" },
] as const;

/** The main catalogue categories as large tiles (Figma "cards", node 4550:33787) linking to the filtered catalogue. */
export async function CategoryTiles({ className = "pt-[120px]" }: { className?: string }) {
  const t = await getT();
  const labels: Record<string, string> = { furniture: t.footer.products.furniture, lighting: t.footer.products.lighting, decor: t.footer.products.decor };
  return (
    <section className={cn("w-full bg-cream px-4 md:px-10", className)}>
      <div className="mx-auto flex w-full max-w-[1360px] flex-col items-center gap-10">
        <div className="flex w-full items-center justify-between gap-6">
          <h2 className="text-[36px] font-medium leading-[1.1] tracking-[-0.04em] text-ink md:text-[52px]">{t.home.productLine.title}</h2>
        </div>
        <ul className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
          {CATEGORY_TILES.map((c) => (
            <li key={c.slug} className="group relative flex h-[449px] flex-col justify-between overflow-hidden bg-[#f2f2f2] p-4">
              <Link href={`/catalogue?category=${c.slug}`} className="absolute inset-0" aria-label={labels[c.slug]} />
              <div className="pointer-events-none absolute inset-x-4 bottom-4 top-[47px]">
                <Image src={c.image} alt="" fill sizes="(min-width: 1280px) 416px, (min-width: 768px) 33vw, 100vw" quality={85} className="object-contain transition-transform duration-500 ease-out group-hover:scale-105" />
              </div>
              <p className="pointer-events-none relative text-[20px] font-medium leading-none tracking-[-0.04em] text-black">{labels[c.slug]}</p>
              <span className="pointer-events-none relative flex size-[46px] items-center justify-center self-end border border-line text-ink transition-colors group-hover:border-dark group-hover:bg-dark group-hover:text-white">
                <ArrowIcon />
              </span>
            </li>
          ))}
        </ul>
        <DotButton href="/catalogue">{t.home.productLine.cta}</DotButton>
      </div>
    </section>
  );
}

// ---------- Brands (Figma "logo section", node 4048:30689) ----------

const BRANDS = ["Kartell", "Moooi", "Luceplan", "Dorelan", "Marset", "Tom Dixon", "Flos", "Vibia"];
const brandSlug = (name: string) => name.toLowerCase().replace(/\s+/g, "-");

/** Manufacturer logos, one colour (#57595B) via a CSS mask; [file, width, height] in px. */
const BRAND_LOGOS: Record<string, [string, number, number]> = {
  Kartell: ["kartell.svg", 150, 44],
  Moooi: ["moooi.svg", 150, 26],
  Luceplan: ["luceplan.svg", 48, 48],
  Dorelan: ["dorelan.png", 130, 30],
  Marset: ["marset.svg", 120, 28],
  "Tom Dixon": ["tom-dixon.svg", 92, 44],
  Flos: ["flos.svg", 100, 38],
  Vibia: ["vibia.svg", 110, 29],
};

export async function BrandsSection() {
  const t = await getT();
  // The strip is duplicated so the marquee can loop seamlessly (translateX -50%).
  const strip = [...BRANDS, ...BRANDS];
  return (
    <section id="brands" className="w-full overflow-hidden bg-cream py-[120px]">
      <div className="flex flex-col items-center gap-6">
        <p className="text-center text-[18px] leading-[1.3] tracking-[-0.04em] text-secondary">{t.home.brands}</p>
        <div className="brands-marquee w-full overflow-hidden" aria-label="Brands we represent">
          <ul className="brands-track flex w-max items-center gap-[15px] pr-[15px]">
            {strip.map((brand, i) => (
              <li key={`${brand}-${i}`} aria-hidden={i >= BRANDS.length} className="shrink-0">
                <Link
                  href={`/brands/${brandSlug(brand)}`}
                  tabIndex={i >= BRANDS.length ? -1 : undefined}
                  className="group flex h-24 w-[233px] items-center justify-center border border-line transition-colors duration-300 hover:border-ink"
                >
                  <span
                    role="img"
                    aria-label={brand}
                    className="block bg-[#57595b] transition-colors duration-300 group-hover:bg-ink"
                    style={{
                      width: BRAND_LOGOS[brand][1],
                      height: BRAND_LOGOS[brand][2],
                      maskImage: `url(/images/brands/${BRAND_LOGOS[brand][0]})`,
                      WebkitMaskImage: `url(/images/brands/${BRAND_LOGOS[brand][0]})`,
                      maskRepeat: "no-repeat",
                      WebkitMaskRepeat: "no-repeat",
                      maskPosition: "center",
                      WebkitMaskPosition: "center",
                      maskSize: "contain",
                      WebkitMaskSize: "contain",
                    }}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ---------- About (Figma node 4217:47660) ----------

const NUMBERS = [140, 40, 15];

export async function AboutSection() {
  const t = await getT();
  return (
    <section id="about" className="w-full">
      <Photo src="/images/home/about.jpg" className="w-full">
        <div className="absolute inset-0 bg-black/30" />
        <div className="relative mx-auto flex min-h-[750px] max-w-[1440px] flex-col justify-end gap-6">
          <div className="flex flex-col gap-6 px-4 md:px-10 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="max-w-[554px] text-[36px] font-medium leading-[1.1] tracking-[-0.04em] text-cream md:text-[52px]">
              {t.home.about.title}
            </h2>
            <div>
              <DotButton variant="primary" href="/contact">{t.home.about.button}</DotButton>
            </div>
          </div>
          <div className="flex flex-col border-t border-cream/40 lg:flex-row lg:items-stretch">
            <div className="flex items-center px-4 py-6 md:px-10 lg:h-[137px] lg:w-1/2">
              <p className="max-w-[554px] text-[16px] leading-[1.3] tracking-[-0.04em] text-cream">{t.home.about.text}</p>
            </div>
            <div className="flex items-stretch gap-2 border-t border-cream/40 px-4 py-6 text-white sm:gap-6 md:gap-[50px] lg:h-[137px] lg:w-1/2 lg:items-center lg:justify-center lg:border-l lg:border-t-0 lg:px-0 lg:py-0">
              {NUMBERS.map((n, i) => (
                <div key={i} className="flex min-w-0 flex-1 flex-col gap-1.5 border-l border-cream/40 px-3 sm:px-4 lg:flex-none">
                  <p className="text-[32px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-[44px] md:text-[64px]">
                    <CountUp value={n} />
                  </p>
                  <p className="text-[14px] leading-[1.3] tracking-[-0.04em] sm:text-[18px]">{t.home.about.numbers[i]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Photo>
    </section>
  );
}
