import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { PersonCard } from "@/components/content/person-card";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export async function People() {
  const t = await getTranslations("home.people");
  const [team, practiceAreas] = await Promise.all([
    getPublishedTeam(),
    getPublishedPracticeAreas(),
  ]);
  const areaNames = new Map(practiceAreas.map((area) => [area.slug, area.name]));
  const resolveAreas = (slugs: string[]) =>
    slugs.map((slug) => areaNames.get(slug)).filter((name): name is string => Boolean(name));

  const featured = team[0];
  const supporting = team.slice(1, 4);

  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-14 grid gap-8 border-b border-line pb-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>{t("overline")}</Overline>
            <h2 className="h1 mt-6 max-w-3xl text-navy-900">
              {t("heading")}
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[1rem] leading-relaxed text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>

        <div className="grid gap-x-10 gap-y-12 lg:grid-cols-12">
          {featured && (
            <div className="lg:col-span-6">
              <PersonCard person={featured} areas={resolveAreas(featured.practiceAreas)} className="lg:[&>div:first-child]:aspect-[4/4.6]" />
            </div>
          )}
          <div className="grid gap-10 sm:grid-cols-2 lg:col-span-6 lg:content-end lg:gap-x-8 lg:gap-y-10">
            {supporting.map((person) => (
              <PersonCard key={person.slug} person={person} areas={resolveAreas(person.practiceAreas)} />
            ))}
          </div>
        </div>

        <div className="mt-14">
          <Button href="/our-people" variant="ghost" className="group px-0 text-navy-900 hover:bg-transparent hover:text-gold-700">
            <span className="border-b border-line pb-1 transition-colors group-hover:border-gold-500">{t("cta")}</span>
          </Button>
        </div>
      </Container>
    </section>
  );
}
