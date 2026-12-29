import Link from "next/link";
import { requireLegalPermission } from "@/lib/auth/legal-access";
import { createLegalClient } from "../../actions";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewLegalClientPage() {
  await requireLegalPermission("CLIENT_MANAGE");
  return <div className="mx-auto w-full max-w-3xl space-y-6"><div><Link href="/admin/legal-operations/clients" className="text-sm text-ink-soft">← Clients</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Add client</h1><p className="mt-2 text-sm text-ink-soft">Client information is confidential and accessible only to authorised administrators.</p></div>
  <form action={createLegalClient} className="space-y-5 rounded-xl border border-line bg-paper p-6"><div className="grid gap-4 sm:grid-cols-2">
    <label className="text-sm text-ink-soft sm:col-span-2">Client / entity name *<input name="name" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Client type<select name="clientType" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="INDIVIDUAL">Individual</option><option value="CORPORATE">Corporate / Organisation</option></select></label>
    <label className="text-sm text-ink-soft">Client code<input name="clientCode" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Organisation<input name="organisation" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Contact person<input name="contactPerson" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Email<input name="email" type="email" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Phone<input name="phone" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Alternate phone<input name="alternatePhone" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Address<textarea name="address" rows={2} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Internal notes<textarea name="notes" rows={3} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
  </div><div className="flex justify-end gap-3"><Link href="/admin/legal-operations/clients" className="rounded-lg border border-line px-4 py-2 text-sm">Cancel</Link><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save client</button></div></form></div>;
}
