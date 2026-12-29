import Link from "next/link";
import { DiaryEventType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireLegalPermission, matterScopeWhere } from "@/lib/auth/legal-access";
import { createDiaryEvent } from "../../actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewDiaryEventPage() {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const [matters,courts,judges,staff]=await Promise.all([
    db.matter.findMany({where:{AND:[{status:{not:"ARCHIVED"}},matterScopeWhere(current)]},orderBy:{number:"asc"},select:{id:true,number:true,title:true}}),
    db.court.findMany({orderBy:{name:"asc"},select:{id:true,name:true,location:true}}),
    db.judge.findMany({orderBy:{name:"asc"},select:{id:true,name:true}}),
    db.legalStaff.findMany({where:{status:"ACTIVE",adminUser:{is:{role:"LEGAL_USER",status:"ACTIVE"}}},orderBy:{lastName:"asc"},select:{id:true,firstName:true,lastName:true}})
  ]);
  return <div className="mx-auto w-full max-w-3xl space-y-6"><div><Link href="/admin/legal-operations/diary" className="text-sm text-ink-soft">← Court Diary</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Schedule diary event</h1><p className="mt-2 text-sm text-ink-soft">Record a hearing, mention, filing deadline or other appointment.</p></div>
  <form action={createDiaryEvent} className="space-y-5 rounded-xl border border-line bg-paper p-6"><div className="grid gap-4 sm:grid-cols-2">
    <label className="text-sm text-ink-soft sm:col-span-2">Event title *<input name="title" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Event type *<select name="eventType" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="" disabled>Select type</option>{Object.values(DiaryEventType).map(t=><option key={t} value={t}>{t.replaceAll("_"," ")}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Matter<select name="matterId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">General / not linked</option>{matters.map(m=><option key={m.id} value={m.id}>{m.number} · {m.title}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Start date and time *<input name="startsAt" type="datetime-local" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">End date and time<input name="endsAt" type="datetime-local" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Reminder target (notifications not yet automated)<input name="reminderAt" type="datetime-local" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Responsible staff<select name="assignedStaffId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Unassigned</option>{staff.map(x=><option key={x.id} value={x.id}>{x.firstName} {x.lastName}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Court<select name="courtId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Not applicable</option>{courts.map(x=><option key={x.id} value={x.id}>{[x.name,x.location].filter(Boolean).join(" · ")}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Judge<select name="judgeId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Not assigned</option>{judges.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Courtroom<input name="courtroom" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Location<input name="location" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-soft"><input type="checkbox" name="allDay"/> All-day event</label>
    <label className="text-sm text-ink-soft sm:col-span-2">Description / preparation notes<textarea name="description" rows={4} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
  </div><div className="flex justify-end gap-3"><Link href="/admin/legal-operations/diary" className="rounded-lg border border-line px-4 py-2 text-sm">Cancel</Link><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save diary event</button></div></form></div>;
}
