import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buildLocalizedMetadata } from "@/lib/seo";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { PersonCard } from "@/components/content/person-card";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("ourPeopleTitle"),
    description: t("ourPeopleDescription"),
    path: "/our-people",
    locale,
  });
}

export default async function OurPeoplePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "people.page" });
  const [team, practiceAreas] = await Promise.all([
    getPublishedTeam(),
    getPublishedPracticeAreas(),
  ]);
  const areaNames = new Map(practiceAreas.map((area) => [area.slug, area.name]));
  const resolveAreas = (slugs: string[]) =>
    slugs.map((slug) => areaNames.get(slug)).filter((name): name is string => Boolean(name));

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={t("heading")}
        lead={t("lead")}
      >
        <p className="text-small text-ink-faint">
          {t("body")}
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((member) => (
            <PersonCard key={member.slug} person={member} areas={resolveAreas(member.practiceAreas)} />
          ))}
        </div>

        <div className="mt-16 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
          <h2 className="h3 text-navy-900">{t("joiningHeading")}</h2>
          <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
            {t.rich("joiningBody", {
              careersLink: (chunks) => (
                <Link href="/careers" className="text-gold-600 underline underline-offset-3 hover:text-navy-800">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>
      </Container>
    </div>
  );
}