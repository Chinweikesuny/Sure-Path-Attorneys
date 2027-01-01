import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

export async function Positioning() {
  const t = await getTranslations("home.positioning");

  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-3">
            <Overline>{t("overline")}</Overline>
          </div>
          <div className="lg:col-span-9">
            <p className="h2 max-w-5xl leading-[1.28] text-navy-900">
              {t.rich("heading", {
                emph: (chunks) => <em className="text-gold-600 not-italic">{chunks}</em>,
              })}
            </p>
            <div className="mt-10 flex items-center gap-6" aria-hidden="true">
              <span className="gold-rule" />
              <span className="text-small uppercase tracking-[0.18em] text-ink-faint">
                {t("approachLabel")}
              </span>
            </div>
            <p className="mt-7 max-w-3xl text-[1rem] leading-relaxed text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
