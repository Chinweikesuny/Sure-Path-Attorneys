import Link from "next/link";
import { db } from "@/lib/db";
import { LegalStaffRole, StaffStatus, type Prisma } from "@prisma/client";
import { requireLegalPermission, hasLegalPermission } from "@/lib/auth/legal-access";
import {
  canDeleteStaffRecord,
  canEditStaffRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteLegalStaff, linkLegalStaffAccount, updateLegalStaff } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<
  { q?: string | string[]; error?: string | string[]; deleted?: string | string[] } | undefined
>;

const inputClass = "mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink";

export default async function LegalStaffPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("LEGAL_STAFF_VIEW");
  const canManageStaff = hasLegalPermission(current, "LEGAL_STAFF_MANAGE");
  const actor = toLegalActor(current);
  const canEditStaff = canManageStaff && canEditStaffRecord(actor);
  const canDeleteStaff = canManageStaff && canDeleteStaffRecord(actor);
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";
  const error = Array.isArray(params?.error) ? params.error[0] : params?.error;
  const deleted = Array.isArray(params?.deleted) ? params.deleted[0] : params?.deleted;
  const terms = q ? q.split(/\s+/).filter(Boolean).slice(0, 6) : [];
  const staffWhere: Prisma.LegalStaffWhereInput = {
    AND: terms.map((term) => ({
      OR: [
        { firstName: { contains: term, mode: "insensitive" } },
        { lastName: { contains: term, mode: "insensitive" } },
        { otherNames: { contains: term, mode: "insensitive" } },
        { staffCode: { contains: term, mode: "insensitive" } },
        { workEmail: { contains: term, mode: "insensitive" } },
        { jobTitle: { contains: term, mode: "insensitive" } },
      ],
    })),
  };
  const [staff, legalAccounts] = await Promise.all([
    db.legalStaff.findMany({
      where: staffWhere,
      orderBy: [{ status: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        staffCode: true,
        firstName: true,
        lastName: true,
        otherNames: true,
        jobTitle: true,
        role: true,
        status: true,
        workEmail: true,
        workPhone: true,
        officeLocation: true,
        notes: true,
        adminUser: { select: { id: true, email: true, status: true } },
      },
    }),
    db.adminUser.findMany({
      where: {
        role: { in: ["LEGAL_USER", "ADMIN", "SUPER_ADMIN", "MANAGING_PARTNER", "PARTNER"] },
        status: { in: ["ACTIVE", "INVITED"] },
      },
      orderBy: { email: "asc" },
      select: {
        id: true,
        email: true,
        status: true,
        legalStaffProfile: { select: { id: true } },
      },
    }),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Staff Directory</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Internal personnel records. These are separate from the public website biographies.
          </p>
        </div>
        {canManageStaff ? (
          <Link href="/admin/legal-operations/staff/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">
            Add staff member
          </Link>
        ) : null}
      </header>

      {deleted === "1" && (
        <div className="rounded-xl border border-line bg-sand/50 px-5 py-3 text-sm text-navy-900">
          Staff record deleted. The person&apos;s login account was not deleted and can still be managed
          under Administrators.
        </div>
      )}
      {error === "self_delete" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700">
          You cannot delete your own staff profile while signed in. Ask another Managing Partner or
          Administrator to remove it.
        </div>
      )}

      <AdminFilterBar
        searchPlaceholder="Search staff name, code, email or position…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          {staff.length} personnel record{staff.length === 1 ? "" : "s"}
        </div>
        {staff.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand text-xs text-ink-faint">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Position</th>
                  <th className="px-5 py-3">Professional role</th>
                  <th className="px-5 py-3">Work email</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Login access</th>
                  {canEditStaff && <th className="px-5 py-3">Manage</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {staff.map((member) => {
                  const options = legalAccounts.filter(
                    (account) =>
                      (!account.legalStaffProfile || account.legalStaffProfile.id === member.id) &&
                      Boolean(member.workEmail) &&
                      account.email.toLowerCase() === member.workEmail?.toLowerCase(),
                  );
                  return (
                    <tr key={member.id}>
                      <td className="px-5 py-4 font-medium text-navy-900 align-top">
                        {[member.firstName, member.otherNames, member.lastName].filter(Boolean).join(" ")}
                        <span className="block text-xs font-normal text-ink-faint">
                          {member.staffCode ?? "No staff code"}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top">{member.jobTitle}</td>
                      <td className="px-5 py-4 align-top">{member.role.replaceAll("_", " ")}</td>
                      <td className="px-5 py-4 align-top">{member.workEmail ?? "—"}</td>
                      <td className="px-5 py-4 align-top">{member.status.replaceAll("_", " ")}</td>
                      <td className="min-w-64 px-5 py-4 align-top">
                        {canManageStaff ? (
                          <form action={linkLegalStaffAccount} className="flex flex-col gap-2">
                            <input type="hidden" name="staffId" value={member.id} />
                            <select
                              name="adminUserId"
                              defaultValue={member.adminUser?.id ?? ""}
                              className="w-full rounded-lg border border-line bg-white px-2 py-2 text-xs"
                            >
                              <option value="">No login linked</option>
                              {options.map((account) => (
                                <option key={account.id} value={account.id}>
                                  {account.email} ({account.status.toLowerCase()})
                                </option>
                              ))}
                            </select>
                            <button className="self-start rounded-lg border border-line px-3 py-1.5 text-xs">
                              Save access link
                            </button>
                            {member.adminUser ? (
                              <span className="text-xs text-ink-faint">
                                Linked login: {member.adminUser.email} · {member.adminUser.status.toLowerCase()}
                              </span>
                            ) : null}
                            {!member.workEmail && !member.adminUser ? (
                              <span className="text-xs text-ink-faint">
                                Add a work email matching the invited login before linking.
                              </span>
                            ) : null}
                          </form>
                        ) : member.adminUser ? (
                          <span className="text-xs text-ink-faint">
                            Linked · {member.adminUser.status.toLowerCase()}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-faint">Not linked</span>
                        )}
                      </td>
                      {canEditStaff && (
                        <td className="px-5 py-4 align-top">
                          <div className="min-w-64 space-y-3">
                            <details>
                              <summary className="cursor-pointer text-xs font-medium text-navy-900 hover:underline">
                                Edit staff record
                              </summary>
                              <form
                                action={updateLegalStaff}
                                className="mt-3 space-y-2 rounded-lg border border-line bg-sand/20 p-3"
                              >
                                <input type="hidden" name="staffId" value={member.id} />
                                <label className="block text-xs text-ink-soft">
                                  First name *
                                  <input name="firstName" required defaultValue={member.firstName} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Last name *
                                  <input name="lastName" required defaultValue={member.lastName} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Other names
                                  <input name="otherNames" defaultValue={member.otherNames ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Position / job title *
                                  <input name="jobTitle" required defaultValue={member.jobTitle} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Staff code
                                  <input name="staffCode" defaultValue={member.staffCode ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Professional role
                                  <select name="role" defaultValue={member.role} className={inputClass}>
                                    {Object.values(LegalStaffRole).map((role) => (
                                      <option key={role} value={role}>{role.replaceAll("_", " ")}</option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Status
                                  <select name="status" defaultValue={member.status} className={inputClass}>
                                    {Object.values(StaffStatus).map((status) => (
                                      <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Work email
                                  <input name="workEmail" type="email" defaultValue={member.workEmail ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Work phone
                                  <input name="workPhone" defaultValue={member.workPhone ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Office location
                                  <input name="officeLocation" defaultValue={member.officeLocation ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Notes
                                  <textarea name="notes" rows={2} defaultValue={member.notes ?? ""} className={inputClass} />
                                </label>
                                <button className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white">
                                  Save staff record
                                </button>
                              </form>
                            </details>
                            {canDeleteStaff && member.id !== current.legalStaff?.id && (
                              <form action={deleteLegalStaff}>
                                <input type="hidden" name="staffId" value={member.id} />
                                <ConfirmSubmitButton
                                  message={`Delete the staff record for ${member.firstName} ${member.lastName}? Their diary event assignments are unlinked, but their login account is NOT deleted (manage or disable it under Administrators).`}
                                >
                                  Delete staff record
                                </ConfirmSubmitButton>
                              </form>
                            )}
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
            {q
              ? `No staff members match “${q}”.`
              : "No internal staff records yet. Staff records will be created here; public team biographies remain unchanged."}
          </p>
        )}
      </div>
      <p className="text-xs text-ink-faint">
        Linkable login accounts include Legal User, Partner, Managing Partner and Administrator accounts whose email matches the staff record&apos;s work email. Linked accounts receive the higher of their system role permissions or their professional role permissions in Legal Operations.
      </p>
    </div>
  );
}
