import Link from "next/link";
import { ClientType } from "@prisma/client";
import { db } from "@/lib/db";
import { hasLegalPermission, requireLegalPermission } from "@/lib/auth/legal-access";
import {
  canDeleteClientRecord,
  canEditClientRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteLegalClient, updateLegalClient } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<
  { q?: string | string[]; deleted?: string | string[]; error?: string | string[] } | undefined
>;

export default async function LegalClientsPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("CLIENT_VIEW");
  const actor = toLegalActor(current);
  const canEditClients = canEditClientRecord(actor);
  const canManageClients = hasLegalPermission(current, "CLIENT_MANAGE");
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";
  const deleted = Array.isArray(params?.deleted) ? params.deleted[0] : params?.deleted;
  const error = Array.isArray(params?.error) ? params.error[0] : params?.error;

  const clients = await db.client.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
            { contactPerson: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      type: true,
      email: true,
      phone: true,
      contactPerson: true,
      address: true,
      notes: true,
      createdById: true,
      _count: { select: { matters: true } },
    },
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Clients</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Confidential client directory and engagement references.
          </p>
        </div>
        {canEditClients && canManageClients && (
          <Link
            href="/admin/legal-operations/clients/new"
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white"
          >
            Add client
          </Link>
        )}
      </header>

      {deleted === "1" && (
        <div className="rounded-xl border border-line bg-sand/50 px-5 py-3 text-sm text-navy-900">
          Client record deleted.
        </div>
      )}
      {error === "has_matters" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700">
          This client cannot be deleted because matters are still linked to it. Remove or reassign
          those matters first.
        </div>
      )}

      <AdminFilterBar
        searchPlaceholder="Search client name, email, phone or contact person…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          Showing {clients.length} client record{clients.length === 1 ? "" : "s"} (maximum 100)
        </div>
        {clients.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand text-xs text-ink-faint">
                <tr>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Matters</th>
                  {(canEditClients || canManageClients) && <th className="px-5 py-3">Manage</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {clients.map((c) => {
                  const canDelete = canDeleteClientRecord(actor, c);
                  return (
                    <tr key={c.id}>
                      <td className="px-5 py-4 font-medium text-navy-900 align-top">
                        {c.name}
                        <span className="block text-xs font-normal text-ink-faint">
                          {c.type.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top">{c.email ?? "—"}</td>
                      <td className="px-5 py-4 align-top">{c.phone ?? "—"}</td>
                      <td className="px-5 py-4 align-top">{c._count.matters}</td>
                      {(canEditClients || canManageClients) && (
                        <td className="px-5 py-4 align-top">
                          <div className="flex min-w-56 flex-col gap-3">
                            {canEditClients && canManageClients && (
                              <details>
                                <summary className="cursor-pointer text-xs font-medium text-navy-900 hover:underline">
                                  Edit client
                                </summary>
                                <form
                                  action={updateLegalClient}
                                  className="mt-3 space-y-2 rounded-lg border border-line bg-sand/20 p-3"
                                >
                                  <input type="hidden" name="clientId" value={c.id} />
                                  <label className="block text-xs text-ink-soft">
                                    Name *
                                    <input
                                      name="name"
                                      required
                                      defaultValue={c.name}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Type
                                    <select
                                      name="type"
                                      defaultValue={c.type}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    >
                                      {Object.values(ClientType).map((type) => (
                                        <option key={type} value={type}>
                                          {type.replaceAll("_", " ")}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Contact person
                                    <input
                                      name="contactPerson"
                                      defaultValue={c.contactPerson ?? ""}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Email
                                    <input
                                      name="email"
                                      type="email"
                                      defaultValue={c.email ?? ""}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Phone
                                    <input
                                      name="phone"
                                      defaultValue={c.phone ?? ""}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Address
                                    <input
                                      name="address"
                                      defaultValue={c.address ?? ""}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <label className="block text-xs text-ink-soft">
                                    Notes
                                    <textarea
                                      name="notes"
                                      rows={2}
                                      defaultValue={c.notes ?? ""}
                                      className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink"
                                    />
                                  </label>
                                  <button className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white">
                                    Save client
                                  </button>
                                </form>
                              </details>
                            )}
                            {canDelete &&
                              (c._count.matters === 0 ? (
                                <form action={deleteLegalClient}>
                                  <input type="hidden" name="clientId" value={c.id} />
                                  <ConfirmSubmitButton
                                    message={`Permanently delete client "${c.name}"? This cannot be undone.`}
                                  >
                                    Delete client
                                  </ConfirmSubmitButton>
                                </form>
                              ) : (
                                <span className="text-[11px] text-ink-faint">
                                  Delete unavailable while matters are linked
                                </span>
                              ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-10 text-sm text-ink-faint">
            {q ? `No clients match “${q}”.` : "No client records have been created yet."}
          </p>
        )}
      </div>
    </div>
  );
}
