import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission, hasLegalPermission } from "@/lib/auth/legal-access";
import { linkLegalStaffAccount } from "../actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function LegalStaffPage() {
  const current = await requireLegalPermission("LEGAL_STAFF_VIEW");
  const canManageStaff = hasLegalPermission(current, "LEGAL_STAFF_MANAGE");
  const [staff, legalAccounts] = await Promise.all([
    db.legalStaff.findMany({
      orderBy: [{ status: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true, staffCode: true, firstName: true, lastName: true, otherNames: true,
        jobTitle: true, role: true, status: true, workEmail: true,
        adminUser: { select: { id: true, email: true, status: true } },
      },
    }),
    db.adminUser.findMany({
      where: { role: "LEGAL_USER", status: { in: ["ACTIVE", "INVITED"] } },
      orderBy: { email: "asc" },
      select: { id: true, email: true, status: true, legalStaffProfile: { select: { id: true } } },
    }),
  ]);
  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p><h1 className="mt-2 font-serif text-3xl text-navy-900">Staff Directory</h1><p className="mt-2 text-sm text-ink-soft">Internal personnel records. These are separate from the public website biographies.</p></div>
      {canManageStaff && <Link href="/admin/legal-operations/staff/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Add staff member</Link>}
    </header>
    <div className="overflow-hidden rounded-xl border border-line bg-paper">
      <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">{staff.length} personnel record{staff.length === 1 ? "" : "s"}</div>
      {staff.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-sand text-xs text-ink-faint"><tr><th className="px-5 py-3">Name</th><th className="px-5 py-3">Position</th><th className="px-5 py-3">Professional role</th><th className="px-5 py-3">Work email</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Login access</th></tr></thead>
        <tbody className="divide-y divide-line">{staff.map(s => {
          const options = legalAccounts.filter(a => (!a.legalStaffProfile || a.legalStaffProfile.id === s.id) && Boolean(s.workEmail) && a.email.toLowerCase() === s.workEmail?.toLowerCase());
          return <tr key={s.id}>
            <td className="px-5 py-4 font-medium text-navy-900">{[s.firstName,s.otherNames,s.lastName].filter(Boolean).join(" ")}<span className="block text-xs font-normal text-ink-faint">{s.staffCode ?? "No staff code"}</span></td>
            <td className="px-5 py-4">{s.jobTitle}</td><td className="px-5 py-4">{s.role.replaceAll("_"," ")}</td><td className="px-5 py-4">{s.workEmail ?? "—"}</td><td className="px-5 py-4">{s.status.replaceAll("_"," ")}</td>
            <td className="min-w-64 px-5 py-4">
              {canManageStaff && <form action={linkLegalStaffAccount} className="flex flex-col gap-2">
                <input type="hidden" name="staffId" value={s.id}/>
                <select name="adminUserId" defaultValue={s.adminUser?.id ?? ""} className="w-full rounded-lg border border-line bg-white px-2 py-2 text-xs">
                  <option value="">No login linked</option>
                  {options.map(a=><option key={a.id} value={a.id}>{a.email} ({a.status.toLowerCase()})</option>)}
                </select>
                <button className="self-start rounded-lg border border-line px-3 py-1.5 text-xs">Save access link</button>
                {s.adminUser&&<span className="text-xs text-ink-faint">Linked login: {s.adminUser.email} · {s.adminUser.status.toLowerCase()}</span>}{!s.workEmail&&!s.adminUser&&<span className="text-xs text-ink-faint">Add a work email matching the invited login before linking.</span>}
              </form>}
            </td>
          </tr>;
        })}</tbody>
      </table></div> : <p className="px-5 py-10 text-sm text-ink-faint">No internal staff records yet. Staff records will be created here; public team biographies remain unchanged.</p>}
    </div>
    <p className="text-xs text-ink-faint">Only accounts invited with the Legal User role appear here. Their Legal Operations permissions follow the professional role recorded above; they receive no website CMS permissions.</p>
  </div>;
}
