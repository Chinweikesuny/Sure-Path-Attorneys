import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

/**
 * Firm positioning statement. An editorial statement in large serif type with
 * a fine gold rule — establishes what the firm represents without a grid of
 * feature cards or unsupported statistics.
 */
export async function Positioning() {
  const t = await getTranslations("home.positioning");

  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <Overline>{t("overline")}</Overline>
          </div>
          <div className="lg:col-span-9">
            <p className="h2 leading-[1.3] text-navy-900">
              {t.rich("heading", {
                emph: (chunks) => <em className="text-gold-600">{chunks}</em>,
              })}
            </p>
            <div className="mt-8 flex items-center gap-6" aria-hidden="true">
              <span className="gold-rule" />
              <span className="text-small uppercase tracking-[0.18em] text-ink-faint">
                {t("approachLabel")}
              </span>
            </div>
            <p className="mt-6 max-w-3xl text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}