import Link from "next/link";
import { MatterType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireLegalPermission } from "@/lib/auth/legal-access";
import { createLegalMatter } from "../../actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewLegalMatterPage() {
  await requireLegalPermission("MATTER_MANAGE");
  const [clients,courts] = await Promise.all([
    db.client.findMany({orderBy:{name:"asc"},select:{id:true,name:true}}),
    db.court.findMany({orderBy:[{state:"asc"},{name:"asc"}],select:{id:true,name:true,division:true,state:true}}),
  ]);
  return <div className="mx-auto w-full max-w-3xl space-y-6"><div><Link href="/admin/legal-operations/matters" className="text-sm text-ink-soft">← Matters</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Register a matter</h1><p className="mt-2 text-sm text-ink-soft">Create the firm’s master matter record. Diary events, tasks and documents will attach to this record in subsequent modules.</p></div>
  <form action={createLegalMatter} className="space-y-5 rounded-xl border border-line bg-paper p-6"><div className="grid gap-4 sm:grid-cols-2">
    <label className="text-sm text-ink-soft">Internal matter reference *<input name="referenceNumber" required placeholder="e.g. SPA/LIT/2026/001" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Matter type *<select name="matterType" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="" disabled>Select type</option>{Object.values(MatterType).map(type=><option key={type} value={type}>{type.replaceAll("_"," ")}</option>)}</select></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Matter title *<input name="title" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Client<select name="clientId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Not linked yet</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Court<select name="courtId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Not applicable / not assigned</option>{courts.map(c=><option key={c.id} value={c.id}>{[c.name,c.division,c.state].filter(Boolean).join(" · ")}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Suit / proceeding number<input name="suitNumber" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Filing date<input name="filingDate" type="date" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Limitation / critical date<input name="limitationDate" type="date" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft">Area of law<input name="areaOfLaw" placeholder="e.g. Commercial litigation" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Opposing party / parties<textarea name="opposingPartySummary" rows={2} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Opposing counsel<textarea name="opposingCounsel" rows={2} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Matter description<textarea name="description" rows={4} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
  </div><div className="flex justify-end gap-3"><Link href="/admin/legal-operations/matters" className="rounded-lg border border-line px-4 py-2 text-sm">Cancel</Link><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Create matter</button></div></form></div>;
}
