import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import {
  getTeamMemberAdmin,
  getPracticeAreasForSelect,
} from "@/lib/admin/team";
import type { TeamMemberDraft } from "@/lib/admin/team-form";
import { getPickerItem } from "@/lib/admin/media-picker";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { TeamMemberForm } from "@/components/admin/team/team-member-form";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(member: NonNullable<Awaited<ReturnType<typeof getTeamMemberAdmin>>>): TeamMemberDraft {
  return {
    id: member.id,
    name: member.name,
    slug: member.slug,
    title: member.title,
    position: member.position,
    shortBio: member.shortBio,
    bio: member.bio,
    education: member.education,
    qualifications: member.qualifications,
    memberships: member.memberships,
    publications: member.publications,
    barAdmissions: member.barAdmissions,
    languages: member.languages,
    email: member.email,
    photoUrl: member.photoUrl,
    photoMediaId: member.photoMediaId,
    photoImageMode: "preserve",
    photoAlt: member.photoAlt,
    featured: member.featured,
    order: member.order,
    status: member.status,
    seoTitle: member.seoTitle,
    seoDescription: member.seoDescription,
    practiceAreaIds: member.practiceAreas.map((a) => a.id),
  };
}

export default async function AdminTeamEditPage({ params, searchParams }: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("TEAM_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const [member, practiceAreaOptions] = await Promise.all([
    getTeamMemberAdmin(id),
    getPracticeAreasForSelect(),
  ]);

  if (!member) notFound();

  const photo = member.photoMediaId ? await getPickerItem(member.photoMediaId) : null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Our People", href: "/admin/team" },
          { label: member.name || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={member.name || "Untitled"}
        description="Edit this profile. Changes are only reflected on the public site when the status is Published."
        action={
          <AdminButton href="/admin/team" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Profile created. {member.status === "DRAFT" ? "It is saved as a draft and can be published now." : "It is live on the public site."}
        </div>
      )}

      <div className="flex items-center gap-2">
        <AdminBadge tone={member.status === "PUBLISHED" ? "success" : member.status === "DRAFT" ? "neutral" : "warning"}>
          {member.status === "PUBLISHED" ? "Published" : member.status === "DRAFT" ? "Draft" : "Archived"}
        </AdminBadge>
        <AdminButton size="sm" variant="ghost" href={`/admin/team/preview/${member.slug}`}>
          Preview
        </AdminButton>
      </div>

      <AdminCard className="p-5 sm:p-8">
        <TeamMemberForm
          mode="edit"
          initial={toDraft(member)}
          initialPhoto={photo}
          practiceAreaOptions={practiceAreaOptions}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}