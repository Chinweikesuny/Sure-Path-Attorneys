import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { InsightCard } from "@/components/content/insight-card";
import { getPublishedArticles } from "@/lib/queries/insights";

/**
 * Homepage insights preview. Structured like a legal publication — one lead
 * editorial piece alongside further listings — not a generic blog card grid.
 * DB-backed, published-only.
 */
export async function Insights() {
  const t = await getTranslations("home.insights");
  const published = await getPublishedArticles();
  const [featured, ...rest] = published;

  return (
    <section>
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>{t("overline")}</Overline>
            <h2 className="h1 mt-6 text-navy-900">
              {t("heading")}
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>

        {featured && <InsightCard article={featured} featured className="pb-12" />}

        {rest.length > 0 && (
          <div className="grid gap-10 border-t border-line pt-12 lg:grid-cols-2">
            {rest.slice(0, 2).map((article) => (
              <InsightCard key={article.slug} article={article} />
            ))}
          </div>
        )}

        <div className="mt-12">
          <Button href="/insights" variant="ghost">
            {t("cta")}
          </Button>
        </div>
      </Container>
    </section>
  );
}