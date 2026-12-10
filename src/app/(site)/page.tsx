import { LetsTalk, ServicesList } from "@/components/site/Sections";
import { ProjectsSlider } from "@/components/home/ProjectsSlider";
import { getSlides } from "@/lib/site-content";
import { getT } from "@/i18n/server";
import { BrandsSection, CategoryTiles, Hero } from "@/components/home/HomeSections";
import { ScrollReveal } from "@/components/home/ScrollReveal";

export const dynamic = "force-dynamic";


export default async function HomePage() {
  const [t, slidesData] = await Promise.all([getT(), getSlides()]);

  return (
    <>
      <Hero />
      <ScrollReveal image="/images/home/features.jpg" slides={t.home.features} />
      <CategoryTiles />
      <BrandsSection />
      <ServicesList stack />
      <ProjectsSlider image={slidesData.image} slides={t.home.projects.slides} cta={{ label: t.home.projects.cta, href: "/catalogue" }} />
      {/* "About us" block (AboutSection in components/home/HomeSections) hidden for now — add it back here to show it */}
      <LetsTalk />
    </>
  );
}
