import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { organizationJsonLd } from "@/lib/seo/json-ld";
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

/**
 * Editorial homepage.
 *
 * Nine sections, sequenced to carry a reader from identity through practice,
 * approach, people, published work and careers to a clear contact action.
 * Visual rhythm alternates paper and sand with two darker, more composed
 * bands (Approach, Contact) as editorial punctuation.
 */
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
      <JsonLdScript data={organizationJsonLd({ logo: settings.logo.src })} />
      <Hero slides={heroSlides} />
      <Positioning />
      <PracticeAreas />
      <Approach />
      <People />
      <Insights />
      <Report />
      <Careers />
      <ContactCta />
    </div>
  );
}