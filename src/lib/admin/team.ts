import "server-only";
import { db } from "@/lib/db";
import { PublishStatus, type Prisma } from "@prisma/client";
import type { PracticeAreaOption } from "@/lib/admin/team-form";

/**
 * Admin team query layer.
 *
 * Read paths for the Team CMS. Mutations live in `team-actions.ts`; the public
 * site continues to use `lib/queries/team.ts` so the two surfaces stay
 * decoupled (admin may look at any status, the public site only PUBLISHED).
 */

export type TeamListItem = {
  id: string;
  name: string;
  slug: string;
  title: string;
  position: string;
  status: PublishStatus;
  featured: boolean;
  order: number;
  updatedAt: Date;
  createdAt: Date;
  practiceAreas: { id: string; name: string; slug: string }[];
};

export type TeamMemberAdmin = {
  id: string;
  name: string;
  slug: string;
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
  photoUrl: string | null;
  photoMediaId: string | null;
  photoAlt: string | null;
  featured: boolean;
  order: number;
  status: PublishStatus;
  seoTitle: string | null;
  seoDescription: string | null;
  createdAt: Date;
  updatedAt: Date;
  practiceAreas: { id: string; name: string; slug: string }[];
};

export type TeamSort =
  | "updated-desc"
  | "updated-asc"
  | "name-asc"
  | "name-desc"
  | "order-asc"
  | "created-desc";

export type TeamListFilter = {
  q?: string;
  status?: PublishStatus;
  sort?: TeamSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: TeamListFilter): Prisma.TeamMemberWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.TeamMemberWhereInput = {};
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { title: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(sort: TeamSort | undefined): Prisma.TeamMemberOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "name-asc":
      return [{ name: "asc" }];
    case "name-desc":
      return [{ name: "desc" }];
    case "order-asc":
      return [{ order: "asc" }, { name: "asc" }];
    case "created-desc":
      return [{ createdAt: "desc" }];
    case "updated-desc":
    default:
      return [{ updatedAt: "desc" }];
  }
}

const practiceAreaSelect = {
  practiceAreas: {
    orderBy: { name: "asc" as const },
    select: { id: true, name: true, slug: true },
  },
} as const;

/**
 * Paginated, filterable team listing for the admin table. Default ordering is
 * most-recently-updated first; the page supplies a size that scales.
 */
export async function listTeamMembers(filter: TeamListFilter): Promise<{
  members: TeamListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [members, total] = await Promise.all([
    db.teamMember.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        title: true,
        position: true,
        status: true,
        featured: true,
        order: true,
        updatedAt: true,
        createdAt: true,
        ...practiceAreaSelect,
      },
    }),
    db.teamMember.count({ where }),
  ]);

  return { members, total, page, pageSize: PAGE_SIZE };
}

/** Full record for the editor, or null when the id doesn't exist. */
export async function getTeamMemberAdmin(id: string): Promise<TeamMemberAdmin | null> {
  const member = await db.teamMember.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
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
      photoUrl: true,
      photoMediaId: true,
      photoAlt: true,
      featured: true,
      order: true,
      status: true,
      seoTitle: true,
      seoDescription: true,
      createdAt: true,
      updatedAt: true,
      ...practiceAreaSelect,
    },
  });
  return member;
}

/** Any-status member by slug, for the guarded admin preview. */
export async function getTeamMemberBySlugForPreview(slug: string): Promise<TeamMemberAdmin | null> {
  const member = await db.teamMember.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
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
      photoUrl: true,
      photoMediaId: true,
      photoAlt: true,
      featured: true,
      order: true,
      status: true,
      seoTitle: true,
      seoDescription: true,
      createdAt: true,
      updatedAt: true,
      ...practiceAreaSelect,
    },
  });
  return member;
}

/** Practice-area options for the assignment checklist (existing records only). */
export async function getPracticeAreasForSelect(): Promise<PracticeAreaOption[]> {
  const areas = await db.practiceArea.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true },
  });
  return areas.map(({ id, name, slug }) => ({ id, name, slug }));
}