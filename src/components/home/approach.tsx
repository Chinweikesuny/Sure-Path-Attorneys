import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

type Pillar = { title: string; body: string };

/**
 * Approach / philosophy section. Presented as a disciplined editorial
 * composition — a large opening statement followed by a numbered column of
 * principles — rather than a grid of feature cards.
 */
export async function Approach() {
  const t = await getTranslations("home.approach");
  const pillars = t.raw("pillars") as Pillar[];

  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Overline onDark>{t("overline")}</Overline>
            <h2 className="h1 mt-6 text-paper">
              {t("heading")}
            </h2>
            <p className="lead mt-6 text-paper/70">
              {t("lead")}
            </p>
            <div className="mt-10 hidden h-px w-full bg-[var(--color-line-on-dark)] lg:block" aria-hidden="true" />
          </div>

          <div className="lg:col-span-7">
            <ul className="flex flex-col">
              {pillars.map((pillar, index) => (
                <li
                  key={pillar.title}
                  className="flex gap-6 border-t border-[var(--color-line-on-dark)] py-6 first:border-t-0 sm:gap-10"
                >
                  <span aria-hidden="true" className="overline shrink-0 text-gold-300">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="h4 text-paper">{pillar.title}</h3>
                    <p className="mt-2 max-w-lg text-[0.9375rem] leading-relaxed text-paper/65">
                      {pillar.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}