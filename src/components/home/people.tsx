import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { PersonCard } from "@/components/content/person-card";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

/**
 * Homepage people preview. Uses an editorial composition — one prominent
 * profile alongside supporting profiles — rather than a uniform card grid,
 * with a clear "Meet our team" link.
 */
export async function People() {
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
        <div className="mb-14 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>Our People</Overline>
            <h2 className="h1 mt-6 text-navy-900">
              The lawyers behind the advice.
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              A team built to deliver precise, commercially minded counsel at
              every level of the firm.
            </p>
          </div>
        </div>

        <div className="grid gap-x-8 gap-y-12 lg:grid-cols-12">
          {/* Prominent profile */}
          {featured && (
            <div className="lg:col-span-6">
              <PersonCard person={featured} areas={resolveAreas(featured.practiceAreas)} className="lg:[&>div:first-child]:aspect-square" />
            </div>
          )}
          {/* Supporting profiles */}
          <div className="grid gap-12 pb-2 sm:grid-cols-2 lg:col-span-6 lg:content-end lg:gap-y-10">
            {supporting.map((person) => (
              <PersonCard key={person.slug} person={person} areas={resolveAreas(person.practiceAreas)} />
            ))}
          </div>
        </div>

        <div className="mt-14">
          <Button href="/our-people" variant="ghost">
            Meet our team →
          </Button>
        </div>
      </Container>
    </section>
  );
}
