import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { organizationJsonLd, organizationOverridesFromSettings } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { resolveHeroSlides } from "@/lib/home/hero-config";
import { Hero } from "@/components/home/hero";
import { Positioning } from "@/components/home/positioning";
import { PracticeAreas } from "@/components/home/practice-areas";
import { Approach } from "@/components/home/approach";
import { People } from "@/components/home/people";
import { Insights } from "@/components/home/insights";
import { Report } from "@/components/home/report";
import { Careers } from "@/components/home/careers";
import { ContactCta } from "@/components/home/contact-cta";
import { Reveal } from "@/components/ui/reveal";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("homeTitle"),
    description: t("homeDescription"),
    path: "/",
    locale,
  });
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const tHero = await getTranslations({ locale, namespace: "hero" });
  const heroSlidesRaw = await resolveHeroSlides();
  const heroSlides = heroSlidesRaw.map((slide) => ({
    ...slide,
    eyebrow: tHero(`slides.${slide.id}.eyebrow`),
    lines: tHero.raw(`slides.${slide.id}.lines`) as string[],
    supporting: tHero(`slides.${slide.id}.supporting`),
  }));
  const settings = await getSiteSettings();

  return (
    <div>
      <JsonLdScript data={organizationJsonLd(organizationOverridesFromSettings(settings))} />
      <Hero slides={heroSlides} />
      <Reveal><Positioning /></Reveal>
      <Reveal><PracticeAreas /></Reveal>
      <Reveal><Approach /></Reveal>
      <Reveal><People /></Reveal>
      <Reveal><Insights /></Reveal>
      <Reveal><Report /></Reveal>
      <Reveal><Careers /></Reveal>
      <Reveal><ContactCta /></Reveal>
    </div>
  );
}
