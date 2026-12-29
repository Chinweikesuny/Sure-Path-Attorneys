import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission } from "@/lib/auth/legal-access";
import { createCourt, createJudge } from "../../actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewCourtPage() {
  await requireLegalPermission("COURT_MANAGE");
  const courts=await db.court.findMany({orderBy:{name:"asc"},select:{id:true,name:true,division:true,state:true}});
  return <div className="mx-auto w-full max-w-3xl space-y-6"><div><Link href="/admin/legal-operations/courts" className="text-sm text-ink-soft">← Courts & Judges</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Court and judge records</h1><p className="mt-2 text-sm text-ink-soft">Add the court first, then register its judicial officers.</p></div>
  <form action={createCourt} className="space-y-4 rounded-xl border border-line bg-paper p-6"><h2 className="font-serif text-xl text-navy-900">Add a court</h2><div className="grid gap-4 sm:grid-cols-2">
    <label className="text-sm text-ink-soft sm:col-span-2">Court name *<input name="name" required placeholder="e.g. High Court of the Federal Capital Territory" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Court level<input name="level" placeholder="e.g. State High Court" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Division<input name="division" placeholder="e.g. Maitama Division" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">City<input name="city" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">State / FCT<input name="state" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Registry phone<input name="registryPhone" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Registry email<input name="registryEmail" type="email" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Address<input name="address" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
  </div><div className="flex justify-end"><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save court</button></div></form>
  <form action={createJudge} className="space-y-4 rounded-xl border border-line bg-paper p-6"><h2 className="font-serif text-xl text-navy-900">Add a judge</h2><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-ink-soft">Judge&apos;s full name *<input name="fullName" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label><label className="text-sm text-ink-soft">Judicial title<input name="title" placeholder="e.g. Hon. Justice" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label><label className="text-sm text-ink-soft sm:col-span-2">Court<select name="courtId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Not linked to a court</option>{courts.map(c=><option key={c.id} value={c.id}>{[c.name,c.division,c.state].filter(Boolean).join(" · ")}</option>)}</select></label></div><div className="flex justify-end"><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save judge</button></div></form></div>;
}
