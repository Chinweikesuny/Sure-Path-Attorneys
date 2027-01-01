import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { organizationJsonLd, organizationOverridesFromSettings } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("aboutTitle"),
    description: t("aboutDescription"),
    path: "/about",
    locale,
  });
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "about" });
  const settings = await getSiteSettings();

  return (
    <div>
      <JsonLdScript data={organizationJsonLd(organizationOverridesFromSettings(settings))} />
      <PageHeader
        overline={t("overline")}
        title={t("heading")}
        lead={t("lead")}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Overline>{t("approachOverline")}</Overline>
          </div>
          <div className="prose-editorial lg:col-span-8">
            <p className="lead">
              {t("approachBody1")}
            </p>
            <p>
              {t("approachBody2")}
            </p>
            <p>
              {t("approachBody3")}
            </p>
          </div>
        </div>
      </Container>

      <section className="bg-sand">
        <Container className="py-[var(--spacing-section)]">
          <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <Overline>{t("valuesOverline")}</Overline>
              <h2 className="h1 mt-6 text-navy-900">{t("valuesHeading")}</h2>
            </div>
          </div>
          <div className="grid gap-x-8 gap-y-12 md:grid-cols-2">
            {(t.raw("values") as { title: string; body: string }[]).map((value, index) => (
              <div key={value.title} className="border-t border-line pt-6">
                <span aria-hidden="true" className="overline text-gold-600">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="h3 mt-4 text-navy-900">{value.title}</h3>
                <p className="mt-3 max-w-md text-[0.9375rem] text-ink-soft">{value.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <Container className="py-[var(--spacing-section)]">
        <div className="border border-line bg-sand p-10 lg:p-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <h2 className="h2 text-navy-900">{t("ctaHeading")}</h2>
              <p className="mt-4 max-w-xl text-[0.9375rem] text-ink-soft">
                {t("ctaBody")}
              </p>
            </div>
            <div className="lg:col-span-4 lg:justify-self-end">
              <Button href="/contact" variant="solid" size="lg" className="w-full sm:w-auto">
                {t("ctaButton")}
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
