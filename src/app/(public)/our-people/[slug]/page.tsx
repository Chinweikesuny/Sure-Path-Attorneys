import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { getPublishedTeamMember } from "@/lib/queries/team";
import { getPracticeArea } from "@/content/practice-areas";
import { PersonProfileContent } from "@/components/content/person-profile-content";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const member = await getPublishedTeamMember(slug);
  if (!member) return {};
  return buildMetadata({
    title: member.seoTitle ?? member.name,
    description: member.seoDescription ?? member.shortBio,
    path: `/our-people/${member.slug}`,
    type: "website",
    ogImage: member.photoUrl,
  });
}

function personJsonLd(member: NonNullable<Awaited<ReturnType<typeof getPublishedTeamMember>>>, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: member.name,
    jobTitle: member.title,
    ...(member.position ? { additionalName: member.position } : {}),
    ...(member.email ? { email: member.email } : {}),
    ...(member.photoUrl ? { image: member.photoUrl } : {}),
    ...(member.bio ? { description: member.bio } : {}),
    ...(member.practiceAreas.length > 0
      ? {
          knowsAbout: member.practiceAreas
            .map((slug) => getPracticeArea(slug))
            .filter((a): a is NonNullable<typeof a> => Boolean(a))
            .map((a) => a.name),
        }
      : {}),
    ...(member.languages.length > 0 ? { knowsLanguage: member.languages } : {}),
    ...(siteConfig.url ? { url } : {}),
  };
}

export default async function MemberPage({ params }: Props) {
  const { slug } = await params;
  const member = await getPublishedTeamMember(slug);
  if (!member) notFound();

  const practiceAreas = member.practiceAreas
    .map((s) => getPracticeArea(s))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const jsonLd = personJsonLd(member, `${siteConfig.url}/our-people/${member.slug}`);

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PageHeader
        overline={member.position}
        title={member.name}
        lead={member.shortBio}
        crumbs={[{ label: "Our People", href: "/our-people" }, { label: member.name }]}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="relative aspect-[3/4] overflow-hidden bg-navy-800">
              {member.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={member.photoUrl}
                  alt={member.photoAlt ?? member.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <span className="font-serif text-6xl text-gold-300/80">SP</span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-8">
            <PersonProfileContent
              name={member.name}
              shortBio={member.shortBio}
              bio={member.bio}
              education={member.education}
              qualifications={member.qualifications}
              memberships={member.memberships}
              publications={member.publications}
              barAdmissions={member.barAdmissions}
              languages={member.languages}
              practiceAreas={practiceAreas.map((a) => ({ slug: a.slug, name: a.name }))}
            />
          </div>
        </div>
      </Container>
    </div>
  );
}