import { buildMetadata } from "@/lib/seo";
import { organizationJsonLd } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { Hero } from "@/components/home/hero";
import { Positioning } from "@/components/home/positioning";
import { PracticeAreas } from "@/components/home/practice-areas";
import { Approach } from "@/components/home/approach";
import { People } from "@/components/home/people";
import { Insights } from "@/components/home/insights";
import { Report } from "@/components/home/report";
import { Careers } from "@/components/home/careers";
import { ContactCta } from "@/components/home/contact-cta";

export const metadata = buildMetadata({
  title: "A full-service Nigerian law firm",
  description:
    "Sure Path Attorneys is a full-service Nigerian law firm delivering precise, commercially-minded legal counsel and advocacy across commercial, dispute resolution and advisory matters.",
});

/**
 * Editorial homepage.
 *
 * Nine sections, sequenced to carry a reader from identity through practice,
 * approach, people, published work and careers to a clear contact action.
 * Visual rhythm alternates paper and sand with two darker, more composed
 * bands (Approach, Contact) as editorial punctuation.
 */
export default async function Home() {
  return (
    <div>
      <JsonLdScript data={organizationJsonLd()} />
      <Hero />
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
