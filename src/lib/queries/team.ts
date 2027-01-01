import { PublishStatus } from "@prisma/client";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Team query layer (DB-backed).
 *
 * Returns plain, serializable objects (not Prisma model instances) so they can
 * be passed directly to React Server Components and components. The public
 * shape deliberately matches the previous `src/content/team` contract
 * (`practiceAreas` is an array of slug strings) to keep component changes
 * minimal and the eventual Admin CMS migration straightforward.
 */

export type TeamMemberPublic = {
  slug: string;
  name: string;
  title: string;
  position: string;
  practiceAreas: string[];
  shortBio: string;
  bio: string;
  education: string[];
  qualifications: string[];
  memberships: string[];
  publications: string[];
  barAdmissions: string[];
  languages: string[];
  email?: string | null;
  featured: boolean;
  photoUrl?: string | null;
  photoAlt?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

function toPublic(member: {
  slug: string;
  name: string;
  title: string;
  position: string;
  shortBio: string;
  bio: string;
  education: string[];
  qualifications: string[];
  memberships: string[];
  publications: string[];
  barAdmissions: string[];
  languages: string[];
  email: string | null;
  featured: boolean;
  photoUrl: string | null;
  photoAlt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  practiceAreas: { slug: string }[];
}): TeamMemberPublic {
  return {
    slug: member.slug,
    name: member.name,
    title: member.title,
    position: member.position,
    practiceAreas: member.practiceAreas.map((p) => p.slug),
    shortBio: member.shortBio,
    bio: member.bio,
    education: member.education,
    qualifications: member.qualifications,
    memberships: member.memberships,
    publications: member.publications,
    barAdmissions: member.barAdmissions,
    languages: member.languages,
    email: member.email,
    featured: member.featured,
    photoUrl: member.photoUrl,
    photoAlt: member.photoAlt,
    seoTitle: member.seoTitle,
    seoDescription: member.seoDescription,
  };
}

/** Published team members ordered by the firm's preferred ordering. */
export const getPublishedTeam = cache(async (): Promise<TeamMemberPublic[]> => {
  const members = await db.teamMember.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      slug: true,
      name: true,
      title: true,
      position: true,
      shortBio: true,
      bio: true,
      education: true,
      qualifications: true,
      memberships: true,
      publications: true,
      barAdmissions: true,
      languages: true,
      email: true,
      featured: true,
      photoUrl: true,
      photoAlt: true,
      seoTitle: true,
      seoDescription: true,
      practiceAreas: { select: { slug: true } },
    },
  });
  return members.map(toPublic);
});

/** Lightweight slug list used by the sitemap — only PUBLISHED members. */
export async function getPublishedTeamSlugs(): Promise<
  { slug: string; updatedAt: Date }[]
> {
  return db.teamMember.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { slug: true, updatedAt: true },
  });
}

/** Published team member by slug, or null. */
export const getPublishedTeamMember = cache(
  async (slug: string): Promise<TeamMemberPublic | null> => {
    const member = await db.teamMember.findFirst({
      where: { slug, status: PublishStatus.PUBLISHED },
      select: {
        slug: true,
        name: true,
        title: true,
        position: true,
        shortBio: true,
        bio: true,
        education: true,
        qualifications: true,
        memberships: true,
        publications: true,
        barAdmissions: true,
        languages: true,
        email: true,
        featured: true,
        photoUrl: true,
        photoAlt: true,
        seoTitle: true,
        seoDescription: true,
        practiceAreas: { select: { slug: true } },
      },
    });
    return member ? toPublic(member) : null;
  },
);
