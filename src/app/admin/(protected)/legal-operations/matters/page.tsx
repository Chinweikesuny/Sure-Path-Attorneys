import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission, matterScopeWhere, hasLegalPermission } from "@/lib/auth/legal-access";
import { canDeleteMatterRecord, canEditMatterRecord, toLegalActor } from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteLegalMatter } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<
  { q?: string | string[]; deleted?: string | string[] } | undefined
>;

export default async function LegalMattersPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("MATTER_VIEW");
  const canCreateMatter = hasLegalPermission(current, "MATTER_MANAGE");
  const actor = toLegalActor(current);
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";
  const deleted = Array.isArray(params?.deleted) ? params.deleted[0] : params?.deleted;

  const matters = await db.matter.findMany({
    where: q
      ? {
          AND: [
            matterScopeWhere(current),
            {
              OR: [
                { number: { contains: q, mode: "insensitive" } },
                { suitNumber: { contains: q, mode: "insensitive" } },
                { title: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
                { opposingCounsel: { contains: q, mode: "insensitive" } },
                { client: { is: { name: { contains: q, mode: "insensitive" } } } },
                {
                  parties: {
                    some: {
                      opposingParty: {
                        is: { name: { contains: q, mode: "insensitive" } },
                      },
                    },
                  },
                },
              ],
            },
          ],
        }
      : matterScopeWhere(current),
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      number: true,
      title: true,
      matterType: true,
      status: true,
      suitNumber: true,
      createdById: true,
      leadAdminId: true,
      client: { select: { name: true } },
      court: { select: { name: true, location: true } },
      matter_members: {
        select: {
          role: true,
          adminUser: {
            select: {
              legalStaffProfile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
    },
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Matters</h1>
          <p className="mt-2 text-sm text-ink-soft">
            The firm’s litigation, ADR, advisory and transactional engagements.
          </p>
        </div>
        {canCreateMatter && (
          <Link
            href="/admin/legal-operations/matters/new"
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white"
          >
            Register matter
          </Link>
        )}
      </header>

      {deleted && (
        <div className="rounded-xl border border-line bg-sand/50 px-5 py-3 text-sm text-navy-900">
          Matter <span className="font-medium">{deleted}</span> was permanently deleted from Legal Operations.
        </div>
      )}

      <AdminFilterBar
        searchPlaceholder="Search matter number, suit number, title, client or party…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          Showing {matters.length} matter record{matters.length === 1 ? "" : "s"} (maximum 100)
        </div>
        {matters.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand text-xs text-ink-faint">
                <tr>
                  <th className="px-5 py-3">Matter</th>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Court / Reference</th>
                  <th className="px-5 py-3">Assigned team</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {matters.map((m) => {
                  const canEdit = canEditMatterRecord(actor, m);
                  const canDelete = canDeleteMatterRecord(actor, m);
                  return (
                    <tr key={m.id}>
                      <td className="px-5 py-4 font-medium text-navy-900">
                        <Link
                          href={"/admin/legal-operations/matters/" + m.id}
                          className="hover:underline"
                        >
                          {m.number}
                          <span className="block font-normal text-ink-soft">{m.title}</span>
                        </Link>
                        <span className="block text-xs text-ink-faint">
                          {m.matterType.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-5 py-4">{m.client.name}</td>
                      <td className="px-5 py-4">
                        {m.suitNumber ?? "—"}
                        <span className="block text-xs text-ink-faint">
                          {m.court
                            ? [m.court.name, m.court.location].filter(Boolean).join(" · ")
                            : "Court not assigned"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {m.matter_members.length
                          ? m.matter_members
                              .map((member) => {
                                const staff = member.adminUser.legalStaffProfile;
                                return staff
                                  ? `${staff.firstName} ${staff.lastName} (${member.role.toLowerCase()})`
                                  : `${member.role.toLowerCase()} member`;
                              })
                              .join(", ")
                          : "Unassigned"}
                      </td>
                      <td className="px-5 py-4">{m.status.replaceAll("_", " ")}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={"/admin/legal-operations/matters/" + m.id}
                            className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-navy-900 hover:bg-sand"
                          >
                            Open
                          </Link>
                          {canEdit && (
                            <Link
                              href={"/admin/legal-operations/matters/" + m.id + "#edit"}
                              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-navy-900 hover:bg-sand"
                            >
                              Edit
                            </Link>
                          )}
                          {canDelete && (
                            <form action={deleteLegalMatter}>
                              <input type="hidden" name="matterId" value={m.id} />
                              <ConfirmSubmitButton
                                message={`Permanently delete matter ${m.number} (${m.title})? Its tasks, linked diary events, document links and matter comments will also be deleted. Uploaded media library files and audit logs are kept.`}
                              >
                                Delete
                              </ConfirmSubmitButton>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-10 text-sm text-ink-faint">
            {q ? `No matters match “${q}” within your access.` : "No matters have been registered yet."}
          </p>
        )}
      </div>
    </div>
  );
}
