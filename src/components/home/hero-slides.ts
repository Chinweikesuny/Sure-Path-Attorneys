import type { StaticImageData } from "next/image";
import { HERO_POSITIONS } from "@/lib/home/hero-positions";

import commercialDoc from "../../../Images/pexels-karola-g-7875991.jpg";
import disputeScales from "../../../Images/pexels-tahaasamett-7781900.jpg";
import regulatoryBook from "../../../Images/pexels-mikhail-nilov-8731042.jpg";
import technologyJustice from "../../../Images/pexels-vuralyavas-14208025.jpg";
import advisoryJustice from "../../../Images/pexels-ekaterina-bolovtsova-6077297.jpg";

/**
 * Homepage hero slideshow content.
 *
 * Each slide pairs an editorial image with its own eyebrow, statement lines
 * and supporting copy. The first slide carries the firm's full positioning
 * statement (Precision. / Discretion. / Commercial judgement.) revealed line
 * by line; the remaining slides then re-state those words individually before
 * moving on to the next-move and advisory statements.
 */
export type HeroSlide = {
  id: string;
  eyebrow: string;
  lines: string[];
  supporting: string;
  image: StaticImageData;
  alt: string;
  /** Object-position per breakpoint as a Tailwind arbitrary utility. */
  position: string;
};

/** Props-safe variant consumed by the client Hero component. */
export type HeroSlideData = Omit<HeroSlide, "image"> & {
  image: StaticImageData | string;
};

export const heroSlides: HeroSlide[] = [
  {
    id: HERO_POSITIONS[0],
    eyebrow: "Corporate & Commercial",
    lines: ["Precision.", "Discretion.", "Commercial judgement."],
    supporting:
      "Strategic legal counsel for transactions that demand clarity and execution.",
    image: commercialDoc,
    alt: "Suited professional reviewing legal documents.",
    position: "object-[50%_28%] lg:object-[64%_42%]",
  },
  {
    id: HERO_POSITIONS[1],
    eyebrow: "Dispute Resolution",
    lines: ["Discretion."],
    supporting:
      "Measured advocacy where commercial interests require disciplined judgment.",
    image: disputeScales,
    alt: "Justice scales on a lawyer's desk.",
    position: "object-[50%_40%] lg:object-[66%_48%]",
  },
  {
    id: HERO_POSITIONS[2],
    eyebrow: "Regulatory & Government",
    lines: ["Commercial judgement."],
    supporting:
      "Navigating regulation, institutions and complex commercial environments.",
    image: regulatoryBook,
    alt: "A hand resting on a volume of law.",
    position: "object-[50%_34%] lg:object-[58%_52%]",
  },
  {
    id: HERO_POSITIONS[3],
    eyebrow: "Technology & Innovation",
    lines: ["The next move."],
    supporting:
      "Legal strategy for businesses operating at the intersection of technology, data and regulation.",
    image: technologyJustice,
    alt: "A golden figure of justice in a law library.",
    position: "object-[50%_30%] lg:object-[66%_44%]",
  },
  {
    id: HERO_POSITIONS[4],
    eyebrow: "Strategic Advisory",
    lines: ["Built for consequence."],
    supporting: "Counsel designed around the decisions that shape businesses.",
    image: advisoryJustice,
    alt: "A figurine of Lady Justice in low light.",
    position: "object-[50%_45%] lg:object-[70%_45%]",
  },
];