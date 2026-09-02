import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getTeamMemberBySlugForPreview } from "@/lib/admin/team";
import { AdminButton } from "@/components/admin/ui";
import { PersonProfileContent } from "@/components/content/person-profile-content";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ slug: string }> };

export default async function AdminTeamPreviewPage({ params }: Context) {
  await requirePermission("TEAM_VIEW");
  const { slug } = await params;
  const member = await getTeamMemberBySlugForPreview(slug);

  if (!member) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 px-4 py-3">
        <p className="text-sm text-gold-700">
          Previewing <strong>{member.name}</strong> — current status:{" "}
          {member.status === "DRAFT" ? "Draft" : member.status === "ARCHIVED" ? "Archived" : "Published"}.
        </p>
        <AdminButton href={`/admin/team/${member.id}`} variant="secondary" size="sm">
          Back to editor
        </AdminButton>
      </div>

      <article className="bg-paper p-6 ring-1 ring-line sm:p-10">
        <div className="border-b border-line pb-6">
          <p className="overline text-gold-600">Our People</p>
          <h1 className="h1 mt-2 text-navy-900">{member.name}</h1>
          {member.title && (
            <p className="mt-2 text-lg text-ink-soft">{member.title}</p>
          )}
        </div>
        <div className="mt-8">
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
            practiceAreas={member.practiceAreas.map((a) => ({ slug: a.slug, name: a.name }))}
            showCredentials
          />
        </div>
      </article>
    </div>
  );
}