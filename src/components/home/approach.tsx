import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

type Pillar = { title: string; body: string };

export async function Approach() {
  const t = await getTranslations("home.approach");
  const pillars = t.raw("pillars") as Pillar[];

  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-14 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <Overline onDark>{t("overline")}</Overline>
            <h2 className="h1 mt-6 max-w-xl text-paper">
              {t("heading")}
            </h2>
            <p className="mt-7 max-w-lg text-[1.02rem] leading-relaxed text-paper/72">
              {t("lead")}
            </p>
            <div className="mt-12 hidden h-px w-24 bg-gold-400/50 lg:block" aria-hidden="true" />
          </div>

          <div className="lg:col-span-7">
            <ul className="flex flex-col">
              {pillars.map((pillar, index) => (
                <li
                  key={pillar.title}
                  className="grid gap-5 border-t border-[var(--color-line-on-dark)] py-7 first:border-t-0 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-8"
                >
                  <span aria-hidden="true" className="overline pt-1 text-gold-300">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="font-serif text-[1.7rem] leading-tight tracking-[-0.01em] text-paper">{pillar.title}</h3>
                    <p className="mt-3 max-w-xl text-[0.96rem] leading-relaxed text-paper/68">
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
