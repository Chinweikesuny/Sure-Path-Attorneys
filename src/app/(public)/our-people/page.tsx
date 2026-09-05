import Link from "next/link";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { PersonCard } from "@/components/content/person-card";
import { buildMetadata } from "@/lib/seo";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export const metadata = buildMetadata({
  title: "Our People",
  description:
    "Meet the lawyers of Sure Path Attorneys. Profiles are illustrative placeholders that will be replaced with the firm's full team before launch.",
  path: "/our-people",
});

export const dynamic = "force-dynamic";

export default async function OurPeoplePage() {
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
        overline="Our People"
        title="The lawyers behind the advice."
        lead="A team built to deliver precise, commercially minded counsel at every level of the firm."
      >
        <p className="text-small text-ink-faint">
          Team profiles are currently placeholders and will be completed before
          launch.
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((member) => (
            <PersonCard key={member.slug} person={member} areas={resolveAreas(member.practiceAreas)} />
          ))}
        </div>

        <div className="mt-16 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
          <h2 className="h3 text-navy-900">Joining the practice</h2>
          <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
            We are committed to developing the next generation of commercial
            lawyers. Explore current openings on our{" "}
            <Link href="/careers" className="text-gold-600 underline underline-offset-3 hover:text-navy-800">
              careers page
            </Link>
            .
          </p>
        </div>
      </Container>
    </div>
  );
}
