import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission, matterScopeWhere } from "@/lib/auth/legal-access";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const links = [
  ["Staff Directory", "Internal personnel records and professional roles.", "/admin/legal-operations/staff"],
  ["Clients", "Client identities and contact records.", "/admin/legal-operations/clients"],
  ["Matters", "Litigation, arbitration, advisory and transactional engagements.", "/admin/legal-operations/matters"],
  ["Courts & Judges", "Reusable court, division and judicial officer records.", "/admin/legal-operations/courts"],
  ["Court Diary", "Hearings, mentions and procedural deadlines.", "/admin/legal-operations/diary"],
  ["Tasks & Assignments", "Work allocation and due-date tracking.", "/admin/legal-operations/tasks"],
] as const;

export default async function LegalOperationsPage() {
  const current = await requireLegalPermission("MATTER_VIEW");
  const matterWhere = matterScopeWhere(current);
  const [staff, clients, matters, activeMatters, courts, upcomingDiary, openTasks] = await Promise.all([
    db.legalStaff.count({ where: { status: "ACTIVE" } }),
    db.client.count(),
    db.matter.count({ where: matterWhere }),
    db.matter.count({ where: { AND: [matterWhere, { status: "ACTIVE" }] } }),
    db.court.count(),
    db.diaryEvent.count({ where: { startsAt: { gte: new Date() }, status: "SCHEDULED" } }),
    db.matterTask.count({ where: { status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } } }),
  ]);
  const recent = await db.matter.findMany({
    where: matterWhere, take: 6, orderBy: { updatedAt: "desc" },
    select: { id: true, referenceNumber: true, title: true, status: true, matterType: true, client: { select: { name: true } } },
  });

  return <div className="mx-auto w-full max-w-6xl space-y-8">
    <header><p className="text-xs font-medium uppercase tracking-widest text-gold-700">Sure Path Attorneys</p><h1 className="mt-2 font-serif text-3xl text-navy-900">Legal Operations</h1><p className="mt-2 max-w-2xl text-sm text-ink-soft">A central workspace for the firm’s personnel, clients, matters and court records.</p></header>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-7">
      {([["Active staff",staff],["Clients",clients],["All matters",matters],["Active matters",activeMatters],["Courts",courts],["Upcoming diary",upcomingDiary],["Open tasks",openTasks]] as const).map(([label,value]) => <div key={label} className="rounded-xl border border-line bg-paper p-5"><p className="text-xs text-ink-faint">{label}</p><p className="mt-2 font-serif text-3xl text-navy-900">{value}</p></div>)}
    </section>
    <section className="grid gap-4 sm:grid-cols-2">
      {links.map(([title,description,href]) => <Link key={href} href={href} className="rounded-xl border border-line bg-paper p-5 transition hover:border-navy-700"><h2 className="font-medium text-navy-900">{title}</h2><p className="mt-2 text-sm text-ink-soft">{description}</p><span className="mt-4 inline-block text-xs font-medium text-gold-700">Open module →</span></Link>)}
    </section>
    <section className="overflow-hidden rounded-xl border border-line bg-paper">
      <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Recently updated matters</h2></div>
      {recent.length ? <div className="divide-y divide-line">{recent.map(m => <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-medium text-navy-900">{m.referenceNumber} · {m.title}</p><p className="mt-1 text-xs text-ink-faint">{m.client?.name ?? "No client linked"} · {m.matterType.replaceAll("_"," ")}</p></div><span className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft">{m.status.replaceAll("_"," ")}</span></div>)}</div> : <p className="px-5 py-8 text-sm text-ink-faint">No matters have been recorded yet.</p>}
    </section>
  </div>;
}
