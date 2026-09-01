import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedTeamMember } from "@/lib/queries/team";
import { getPracticeArea } from "@/content/practice-areas";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const team = await getPublishedTeam();
  return team.map((member) => ({ slug: member.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const member = await getPublishedTeamMember(slug);
  if (!member) return {};
  return buildMetadata({
    title: member.name,
    description: member.shortBio,
    path: `/our-people/${member.slug}`,
  });
}

function Section({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="border-t border-line pt-6 first:border-t-0">
      <p className="overline text-gold-600">{label}</p>
      <ul className="mt-4 flex flex-col gap-2 text-[0.9375rem] text-ink-soft">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export default async function MemberPage({ params }: Props) {
  const { slug } = await params;
  const member = await getPublishedTeamMember(slug);
  if (!member) notFound();

  const areas = member.practiceAreas
    .map((s) => getPracticeArea(s))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <div>
      <PageHeader
        overline={`${member.position}`}
        title={member.name}
        lead={member.shortBio}
        crumbs={[{ label: "Our People", href: "/our-people" }, { label: member.name }]}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="relative aspect-[3/4] overflow-hidden bg-navy-800">
              <div className="flex h-full items-center justify-center">
                <span className="font-serif text-6xl text-gold-300/80">SP</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            <h2 className="h2 text-navy-900">Profile</h2>
            <div className="prose-editorial mt-6 max-w-3xl">
              <p className="lead">{member.bio}</p>
            </div>

            {areas.length > 0 && (
              <div className="mt-8 border-t border-line pt-6">
                <p className="overline text-gold-600">Practice areas</p>
                <ul className="mt-4 flex flex-col gap-2 text-[0.9375rem] text-ink-soft">
                  {areas.map((area) => (
                    <li key={area.slug}>
                      <a href={`/practice-areas/${area.slug}`} className="text-navy-900 underline underline-offset-3 hover:text-gold-600">
                        {area.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-10 flex flex-col gap-5">
              <Section label="Education" items={member.education} />
              <Section label="Qualifications" items={member.qualifications} />
              <Section label="Memberships" items={member.memberships} />
              <Section label="Publications" items={member.publications} />
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
