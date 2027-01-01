import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { absoluteUrl } from "@/lib/seo/json-ld";
import { siteConfig } from "@/lib/site";
import { getPublishedTeamMember } from "@/lib/queries/team";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { PersonProfileContent } from "@/components/content/person-profile-content";
import { MediaImage } from "@/components/content/media-image";
import { JsonLdScript } from "@/components/seo/json-ld-script";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const member = await getPublishedTeamMember(slug);
  if (!member) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: member.seoTitle ?? member.name,
    description: member.seoDescription ?? member.shortBio,
    path: `/our-people/${member.slug}`,
    type: "website",
    ogImage: member.photoUrl,
    locale,
  });
}

function personJsonLd(
  member: NonNullable<Awaited<ReturnType<typeof getPublishedTeamMember>>>,
  url: string,
  areaNameBySlug: Map<string, string>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: member.name,
    jobTitle: member.title,
    ...(member.position ? { additionalName: member.position } : {}),
    ...(member.email ? { email: member.email } : {}),
    ...(member.photoUrl ? { image: absoluteUrl(member.photoUrl) } : {}),
    ...(member.bio ? { description: member.bio } : {}),
    ...(member.practiceAreas.length > 0
      ? {
          knowsAbout: member.practiceAreas
            .map((slug) => areaNameBySlug.get(slug))
            .filter((name): name is string => Boolean(name)),
        }
      : {}),
    ...(member.languages.length > 0 ? { knowsLanguage: member.languages } : {}),
    ...(siteConfig.url ? { url } : {}),
  };
}

export default async function MemberPage({ params }: Props) {
  const { slug, locale } = await params;
  const t = await getTranslations({ locale, namespace: "people.detail" });
  const [member, practiceAreas] = await Promise.all([
    getPublishedTeamMember(slug),
    getPublishedPracticeAreas(),
  ]);
  if (!member) notFound();

  // Only published practice areas resolve on the public profile — a member may
  // reference an area the firm later withdraws (draft/archived), which should
  // not surface a link to a page that no longer renders.
  const areaNameBySlug = new Map(practiceAreas.map((area) => [area.slug, area.name]));
  const profileAreas = member.practiceAreas
    .filter((memberSlug) => areaNameBySlug.has(memberSlug))
    .map((memberSlug) => ({ slug: memberSlug, name: areaNameBySlug.get(memberSlug) as string }));

  const jsonLd = {
    ...personJsonLd(
      member,
      `${siteConfig.url}/${locale}/our-people/${member.slug}`,
      areaNameBySlug,
    ),
    worksFor: {
      "@type": "Organization",
      name: siteConfig.legalName,
      url: siteConfig.url,
    },
  };

  return (
    <div>
      <JsonLdScript data={jsonLd} />
      <PageHeader
        overline={member.position}
        title={member.name}
        lead={member.shortBio}
        crumbs={[{ label: t("breadcrumb"), href: "/our-people" }, { label: member.name }]}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="relative aspect-[3/4] overflow-hidden bg-navy-800">
              {member.photoUrl ? (
                <MediaImage
                  src={member.photoUrl}
                  alt={member.photoAlt ?? member.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <span className="font-serif text-6xl text-gold-300/80">{t("monogramFallback")}</span>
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
              practiceAreas={profileAreas}
            />
          </div>
        </div>
      </Container>
    </div>
  );
}