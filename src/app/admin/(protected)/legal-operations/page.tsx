import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission, hasLegalPermission, matterScopeWhere, diaryScopeWhere, taskScopeWhere } from "@/lib/auth/legal-access";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const links = [
  { title: "Staff Directory", description: "Internal personnel records and professional roles.", href: "/admin/legal-operations/staff", permission: "LEGAL_STAFF_VIEW" },
  { title: "Clients", description: "Client identities and contact records.", href: "/admin/legal-operations/clients", permission: "CLIENT_VIEW" },
  { title: "Matters", description: "Litigation, arbitration, advisory and transactional engagements.", href: "/admin/legal-operations/matters", permission: "MATTER_VIEW" },
  { title: "Courts & Judges", description: "Reusable court, division and judicial officer records.", href: "/admin/legal-operations/courts", permission: "COURT_VIEW" },
  { title: "Court Diary", description: "Hearings, mentions and procedural deadlines.", href: "/admin/legal-operations/diary", permission: "DIARY_VIEW" },
  { title: "Tasks & Assignments", description: "Work allocation and due-date tracking.", href: "/admin/legal-operations/tasks", permission: "TASK_VIEW" },
] as const;

export default async function LegalOperationsPage() {
  const current = await requireLegalPermission("MATTER_VIEW");
  const matterWhere = matterScopeWhere(current);
  const canViewStaff = hasLegalPermission(current, "LEGAL_STAFF_VIEW");
  const canViewClients = hasLegalPermission(current, "CLIENT_VIEW");
  const [staff, clients, matters, activeMatters, courts, upcomingDiary, openTasks] = await Promise.all([
    canViewStaff ? db.legalStaff.count({ where: { status: "ACTIVE" } }) : Promise.resolve(null),
    canViewClients ? db.client.count() : Promise.resolve(null),
    db.matter.count({ where: matterWhere }),
    db.matter.count({ where: { AND: [matterWhere, { status: "ACTIVE" }] } }),
    hasLegalPermission(current, "COURT_VIEW") ? db.court.count() : Promise.resolve(null),
    hasLegalPermission(current, "DIARY_VIEW") ? db.diaryEvent.count({ where: { AND: [{ startsAt: { gte: new Date() }, status: "SCHEDULED" }, diaryScopeWhere(current)] } }) : Promise.resolve(null),
    hasLegalPermission(current, "TASK_VIEW") ? db.matterTask.count({ where: { AND: [{ status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] } }, taskScopeWhere(current)] } }) : Promise.resolve(null),
  ]);
  const metrics = [
    ...(hasLegalPermission(current, "LEGAL_STAFF_VIEW") ? [["Active staff", staff] as const] : []),
    ...(hasLegalPermission(current, "CLIENT_VIEW") ? [["Clients", clients] as const] : []),
    ["Accessible matters", matters] as const,
    ["Active matters", activeMatters] as const,
    ...(hasLegalPermission(current, "COURT_VIEW") ? [["Courts", courts] as const] : []),
    ...(hasLegalPermission(current, "DIARY_VIEW") ? [["Upcoming diary", upcomingDiary] as const] : []),
    ...(hasLegalPermission(current, "TASK_VIEW") ? [["Open tasks", openTasks] as const] : []),
  ];
  const visibleLinks = links.filter((item) => hasLegalPermission(current, item.permission));
  const recent = await db.matter.findMany({
    where: matterWhere, take: 6, orderBy: { updatedAt: "desc" },
    select: { id: true, referenceNumber: true, title: true, status: true, matterType: true, client: { select: { name: true } } },
  });
  const stats = [
    ...(staff === null ? [] : [["Active staff", staff] as const]),
    ...(clients === null ? [] : [["Clients", clients] as const]),
    ["Assigned matters", matters] as const,
    ["Active matters", activeMatters] as const,
    ...(courts === null ? [] : [["Courts", courts] as const]),
    ...(upcomingDiary === null ? [] : [["Upcoming diary", upcomingDiary] as const]),
    ...(openTasks === null ? [] : [["Open tasks", openTasks] as const]),
  ];
  const visibleLinks = links.filter(([, , , permission]) => hasLegalPermission(current, permission));

  return <div className="mx-auto w-full max-w-6xl space-y-8">
    <header><p className="text-xs font-medium uppercase tracking-widest text-gold-700">Sure Path Attorneys</p><h1 className="mt-2 font-serif text-3xl text-navy-900">Legal Operations</h1><p className="mt-2 max-w-2xl text-sm text-ink-soft">A secure workspace for matters and the operational functions authorised for your role.</p></header>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(([label,value]) => <div key={label} className="rounded-xl border border-line bg-paper p-5"><p className="text-xs text-ink-faint">{label}</p><p className="mt-2 font-serif text-3xl text-navy-900">{value}</p></div>)}
    </section>
    <section className="grid gap-4 sm:grid-cols-2">
      {visibleLinks.map(([title,description,href]) => <Link key={href} href={href} className="rounded-xl border border-line bg-paper p-5 transition hover:border-navy-700"><h2 className="font-medium text-navy-900">{title}</h2><p className="mt-2 text-sm text-ink-soft">{description}</p><span className="mt-4 inline-block text-xs font-medium text-gold-700">Open module →</span></Link>)}
    </section>
    <section className="overflow-hidden rounded-xl border border-line bg-paper">
      <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Recently updated matters</h2></div>
      {recent.length ? <div className="divide-y divide-line">{recent.map(m => <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-medium text-navy-900">{m.referenceNumber} · {m.title}</p><p className="mt-1 text-xs text-ink-faint">{m.client?.name ?? "No client linked"} · {m.matterType.replaceAll("_"," ")}</p></div><span className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft">{m.status.replaceAll("_"," ")}</span></div>)}</div> : <p className="px-5 py-8 text-sm text-ink-faint">No matters have been assigned to this account yet.</p>}
    </section>
  </div>;
}
