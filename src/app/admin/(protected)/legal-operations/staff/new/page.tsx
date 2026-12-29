import Link from "next/link";
import { LegalStaffRole } from "@prisma/client";
import { requireLegalPermission } from "@/lib/auth/legal-access";
import { createLegalStaff } from "../../actions";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewLegalStaffPage() {
  await requireLegalPermission("LEGAL_STAFF_MANAGE");
  return <div className="mx-auto w-full max-w-3xl space-y-6">
    <div><Link href="/admin/legal-operations/staff" className="text-sm text-ink-soft hover:text-navy-900">← Staff Directory</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Add staff member</h1><p className="mt-2 text-sm text-ink-soft">Create an internal personnel record. This does not publish a website biography or create a login.</p></div>
    <form action={createLegalStaff} className="space-y-5 rounded-xl border border-line bg-paper p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-ink-soft">First name *<input name="firstName" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Last name *<input name="lastName" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Other names<input name="otherNames" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Staff code<input name="staffCode" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Job title *<input name="jobTitle" required placeholder="e.g. Senior Associate" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Professional role *<select name="role" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="" disabled>Select role</option>{Object.values(LegalStaffRole).map(role => <option key={role} value={role}>{role.replaceAll("_"," ")}</option>)}</select></label>
        <label className="text-sm text-ink-soft">Work email<input name="workEmail" type="email" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft">Work phone<input name="workPhone" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
        <label className="text-sm text-ink-soft sm:col-span-2">Office location<input name="officeLocation" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
      </div>
      <div className="flex justify-end gap-3"><Link href="/admin/legal-operations/staff" className="rounded-lg border border-line px-4 py-2 text-sm">Cancel</Link><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save staff record</button></div>
    </form>
  </div>;
}
