import Link from "next/link";
import { MatterPriority } from "@prisma/client";
import { db } from "@/lib/db";
import { requireLegalPermission, matterScopeWhere } from "@/lib/auth/legal-access";
import { createMatterTask } from "../../actions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function NewMatterTaskPage() {
  const current = await requireLegalPermission("TASK_MANAGE");
  const [matters,staff]=await Promise.all([db.matter.findMany({where:{AND:[{status:{not:"ARCHIVED"}},matterScopeWhere(current)]},orderBy:{number:"asc"},select:{id:true,number:true,title:true}}),db.legalStaff.findMany({where:{status:"ACTIVE",adminUser:{is:{role:"LEGAL_USER",status:"ACTIVE"}}},orderBy:{lastName:"asc"},select:{firstName:true,lastName:true,adminUser:{select:{id:true}}}})]);
  return <div className="mx-auto w-full max-w-3xl space-y-6"><div><Link href="/admin/legal-operations/tasks" className="text-sm text-ink-soft">← Tasks</Link><h1 className="mt-3 font-serif text-3xl text-navy-900">Create task</h1><p className="mt-2 text-sm text-ink-soft">Assign responsibility and a due date. Matter-linked tasks are added to the matter activity history.</p></div>
  <form action={createMatterTask} className="space-y-5 rounded-xl border border-line bg-paper p-6"><div className="grid gap-4 sm:grid-cols-2">
    <label className="text-sm text-ink-soft sm:col-span-2">Task title *<input name="title" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft">Matter<select name="matterId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">General firm task</option>{matters.map(m=><option key={m.id} value={m.id}>{m.number} · {m.title}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Assigned staff<select name="assignedAdminId" defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"><option value="">Unassigned</option>{staff.map(x=>x.adminUser ? <option key={x.adminUser.id} value={x.adminUser.id}>{x.firstName} {x.lastName}</option> : null)}</select></label>
    <label className="text-sm text-ink-soft">Priority<select name="priority" defaultValue="MEDIUM" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">{Object.values(MatterPriority).map(x=><option key={x} value={x}>{x}</option>)}</select></label>
    <label className="text-sm text-ink-soft">Due date<input name="dueAt" type="datetime-local" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    <label className="text-sm text-ink-soft sm:col-span-2">Instructions / description<textarea name="description" rows={4} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
  </div><div className="flex justify-end gap-3"><Link href="/admin/legal-operations/tasks" className="rounded-lg border border-line px-4 py-2 text-sm">Cancel</Link><button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">Save task</button></div></form></div>;
}
