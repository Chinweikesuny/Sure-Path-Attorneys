import Link from "next/link";
import type { LegalStaffRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  requireLegalPermission,
  hasLegalPermission,
  matterScopeWhere,
  diaryScopeWhere,
  taskScopeWhere,
  type LegalAccessContext,
} from "@/lib/auth/legal-access";
import { legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";
import { db } from "@/lib/db";
import { getDashboardStats, getRecentActivity } from "@/lib/admin/dashboard";
import { auditActionLabel, auditEntityLabel, formatRelativeTime } from "@/lib/admin/format";
import { countUnreadNotifications } from "@/lib/notifications/service";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const TIME_ZONE = "Africa/Lagos";
const OPEN_TASK_STATUSES = ["TODO", "IN_PROGRESS", "BLOCKED"] as const;

type TaskRow = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: Date | null;
  matter: { id: string; referenceNumber: string; title: string } | null;
  assignedStaff: { firstName: string; lastName: string } | null;
  assignedAdmin: { name: string } | null;
};

function datePartsInLagos(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: values.year, month: values.month, day: values.day };
}

function dateKey(date: Date): string {
  const p = datePartsInLagos(date);
  return p.year + "-" + p.month + "-" + p.day;
}

function shiftDateKey(key: string, days: number): string {
  const date = new Date(key + "T12:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function mondayKey(date: Date): string {
  const key = dateKey(date);
  const weekday = new Date(key + "T12:00:00.000Z").getUTCDay();
  return shiftDateKey(key, -((weekday + 6) % 7));
}

function lagosMidnight(key: string): Date {
  // Nigeria observes UTC+01:00 year-round.
  return new Date(key + "T00:00:00.000+01:00");
}

function formatDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-NG", { timeZone: TIME_ZONE, ...options }).format(date);
}

function greeting(date: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-NG", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function allowsLegalRole(role: LegalStaffRole | "SUPER_ADMIN" | null, permission: Parameters<typeof legalRoleHasPermission>[1]): boolean {
  return role === "SUPER_ADMIN" || (role !== null && legalRoleHasPermission(role, permission));
}

function priorityRank(priority: string): number {
  return ({ URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 } as Record<string, number>)[priority] ?? 4;
}

function statusLabel(value: string): string {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function getLegalDashboardData(current: LegalAccessContext, now: Date) {
  const todayKey = dateKey(now);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const weekStartKey = mondayKey(now);
  const weekEndKey = shiftDateKey(weekStartKey, 7);
  const fortnightKey = shiftDateKey(todayKey, 14);
  const todayStart = lagosMidnight(todayKey);
  const tomorrowStart = lagosMidnight(tomorrowKey);
  const weekStart = lagosMidnight(weekStartKey);
  const weekEnd = lagosMidnight(weekEndKey);
  const fortnightEnd = lagosMidnight(fortnightKey);

  const canMatters = hasLegalPermission(current, "MATTER_VIEW");
  const canClients = hasLegalPermission(current, "CLIENT_VIEW");
  const canStaff = hasLegalPermission(current, "LEGAL_STAFF_VIEW");
  const canTasks = hasLegalPermission(current, "TASK_VIEW");
  const canDiary = hasLegalPermission(current, "DIARY_VIEW");
  const canActivity = hasLegalPermission(current, "ACTIVITY_VIEW");

  const matterWhere = matterScopeWhere(current);
  const taskWhere = taskScopeWhere(current);
  const diaryWhere = diaryScopeWhere(current);

  const [
    activeMatters,
    totalMatters,
    onHoldMatters,
    clientCount,
    staffCount,
    todayTaskCount,
    overdueTaskCount,
    weekTaskRows,
    todayTasks,
    overdueTasks,
    upcomingDiaryCount,
    diaryEvents,
    recentMatters,
    recentActivities,
  ] = await Promise.all([
    canMatters ? db.matter.count({ where: { AND: [matterWhere, { status: "ACTIVE" }] } }) : Promise.resolve(null),
    canMatters ? db.matter.count({ where: matterWhere }) : Promise.resolve(null),
    canMatters ? db.matter.count({ where: { AND: [matterWhere, { status: "ON_HOLD" }] } }) : Promise.resolve(null),
    canClients ? db.client.count() : Promise.resolve(null),
    canStaff ? db.legalStaff.count({ where: { status: "ACTIVE" } }) : Promise.resolve(null),
    canTasks ? db.matterTask.count({ where: { AND: [taskWhere, { status: { in: [...OPEN_TASK_STATUSES] }, dueAt: { gte: todayStart, lt: tomorrowStart } }] } }) : Promise.resolve(null),
    canTasks ? db.matterTask.count({ where: { AND: [taskWhere, { status: { in: [...OPEN_TASK_STATUSES] }, dueAt: { lt: todayStart } }] } }) : Promise.resolve(null),
    canTasks ? db.matterTask.findMany({
      where: { AND: [taskWhere, { dueAt: { gte: weekStart, lt: weekEnd } }] },
      select: { dueAt: true, status: true },
    }) : Promise.resolve([]),
    canTasks ? db.matterTask.findMany({
      where: { AND: [taskWhere, { status: { in: [...OPEN_TASK_STATUSES] }, dueAt: { gte: todayStart, lt: tomorrowStart } }] },
      orderBy: { dueAt: "asc" },
      take: 8,
      select: {
        id: true, title: true, status: true, priority: true, dueAt: true,
        matter: { select: { id: true, referenceNumber: true, title: true } },
        assignedStaff: { select: { firstName: true, lastName: true } },
        assignedAdmin: { select: { name: true } },
      },
    }) : Promise.resolve([] as TaskRow[]),
    canTasks ? db.matterTask.findMany({
      where: { AND: [taskWhere, { status: { in: [...OPEN_TASK_STATUSES] }, dueAt: { lt: todayStart } }] },
      orderBy: { dueAt: "desc" },
      take: 5,
      select: {
        id: true, title: true, status: true, priority: true, dueAt: true,
        matter: { select: { id: true, referenceNumber: true, title: true } },
        assignedStaff: { select: { firstName: true, lastName: true } },
        assignedAdmin: { select: { name: true } },
      },
    }) : Promise.resolve([] as TaskRow[]),
    canDiary ? db.diaryEvent.count({
      where: { AND: [diaryWhere, { status: "SCHEDULED", startsAt: { gte: now, lt: fortnightEnd } }] },
    }) : Promise.resolve(null),
    canDiary ? db.diaryEvent.findMany({
      where: { AND: [diaryWhere, { status: "SCHEDULED", startsAt: { gte: now, lt: fortnightEnd } }] },
      orderBy: { startsAt: "asc" },
      take: 6,
      select: {
        id: true, title: true, eventType: true, startsAt: true, endsAt: true,
        location: true, courtroom: true, matterId: true,
        matter: { select: { id: true, referenceNumber: true, title: true } },
        court: { select: { name: true, division: true } },
        assignedStaff: { select: { firstName: true, lastName: true } },
      },
    }) : Promise.resolve([]),
    canMatters ? db.matter.findMany({
      where: matterWhere,
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true, referenceNumber: true, title: true, status: true, matterType: true, updatedAt: true,
        client: { select: { name: true } },
      },
    }) : Promise.resolve([]),
    canMatters && canActivity ? db.matterActivity.findMany({
      where: { matter: matterWhere },
      orderBy: { occurredAt: "desc" },
      take: 5,
      select: {
        id: true, summary: true, activityType: true, occurredAt: true,
        author: { select: { name: true } },
        matter: { select: { referenceNumber: true, title: true } },
      },
    }) : Promise.resolve([]),
  ]);

  const days = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDateKey(weekStartKey, index);
    const items = weekTaskRows.filter((task) => task.dueAt && dateKey(task.dueAt) === key);
    return {
      key,
      label: formatDate(lagosMidnight(key), { weekday: "short" }),
      day: formatDate(lagosMidnight(key), { day: "numeric" }),
      total: items.length,
      completed: items.filter((task) => task.status === "COMPLETED").length,
      isToday: key === todayKey,
    };
  });

  return {
    activeMatters, totalMatters, onHoldMatters, clientCount, staffCount,
    todayTaskCount, overdueTaskCount, days: canTasks ? days : [],
    todayTasks: [...todayTasks].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority)),
    overdueTasks: [...overdueTasks].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority)),
    upcomingDiaryCount, diaryEvents, recentMatters, recentActivities,
    weekLabel: formatDate(weekStart, { day: "numeric", month: "short" }) + " – " + formatDate(lagosMidnight(shiftDateKey(weekEndKey, -1)), { day: "numeric", month: "short" }),
  };
}

function Metric({ label, value, note, emphasis = false }: { label: string; value: number | null; note: string; emphasis?: boolean }) {
  if (value === null) return null;
  return (
    <div className={"border-l px-4 py-1 first:border-l-0 first:pl-0 " + (emphasis ? "border-[#C7A66A]" : "border-white/15")}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">{label}</p>
      <p className="mt-1 font-serif text-3xl leading-none text-white sm:text-4xl">{value.toLocaleString("en-NG")}</p>
      <p className="mt-2 text-[11px] text-white/55">{note}</p>
    </div>
  );
}

function SectionHeading({ eyebrow, title, href, linkLabel = "View all" }: { eyebrow: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">{title}</h2>
      </div>
      {href && <Link href={href} className="shrink-0 text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4 hover:text-gold-700">{linkLabel} <span aria-hidden="true">↗</span></Link>}
    </div>
  );
}

function TaskLine({ task, overdue = false }: { task: TaskRow; overdue?: boolean }) {
  const assignee = task.assignedStaff
    ? task.assignedStaff.firstName + " " + task.assignedStaff.lastName
    : task.assignedAdmin?.name ?? "Unassigned";
  return (
    <li className="flex gap-3 border-t border-line py-3 first:border-t-0">
      <span className={"mt-1 h-2 w-2 shrink-0 rounded-full " + (task.priority === "URGENT" ? "bg-red-600" : task.priority === "HIGH" ? "bg-amber-600" : "bg-[#B89A62]")} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-snug text-navy-900">{task.title}</p>
        <p className="mt-1 truncate text-[11px] text-ink-faint">
          {task.matter ? task.matter.referenceNumber + " · " + task.matter.title : "Firm task"} · {assignee}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={"text-[11px] font-semibold " + (overdue ? "text-red-700" : "text-ink-soft")}>
          {task.dueAt ? formatDate(task.dueAt, { hour: "2-digit", minute: "2-digit" }) : "No time"}
        </p>
        <p className="mt-1 text-[10px] text-ink-faint">{statusLabel(task.priority)} · {statusLabel(task.status)}</p>
      </div>
    </li>
  );
}

function QuickLink({ href, label, detail }: { href: string; label: string; detail: string }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center justify-between gap-3 border border-line bg-white px-3 py-3 transition-colors hover:border-gold-500 hover:bg-sand">
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-navy-900">{label}</span>
        <span className="mt-0.5 block truncate text-[10px] text-ink-faint">{detail}</span>
      </span>
      <span className="text-lg text-gold-700 transition-transform group-hover:translate-x-1" aria-hidden="true">↗</span>
    </Link>
  );
}

export default async function AdminDashboardPage() {
  const current = await requireAdmin();
  const now = new Date();
  const role = current.admin.role;
  const firstName = current.admin.name.split(/\s+/)[0] || "Counsel";

  let legalRole: LegalStaffRole | "SUPER_ADMIN" | null = role === "SUPER_ADMIN" ? "SUPER_ADMIN" : null;
  if (role === "ADMIN" || role === "LEGAL_USER") {
    const profile = await db.legalStaff.findUnique({
      where: { adminUserId: current.admin.id },
      select: { role: true, status: true },
    });
    if (profile?.status === "ACTIVE") legalRole = profile.role;
    else if (role === "LEGAL_USER") redirect("/admin/unauthorized");
  }

  const legalEntryPermission = allowsLegalRole(legalRole, "MATTER_VIEW")
    ? "MATTER_VIEW"
    : allowsLegalRole(legalRole, "COURT_VIEW")
      ? "COURT_VIEW"
      : allowsLegalRole(legalRole, "TASK_VIEW")
        ? "TASK_VIEW"
        : null;
  const legalContext = legalEntryPermission ? await requireLegalPermission(legalEntryPermission) : null;
  const canUseCms = hasPermission(role, "TEAM_VIEW");
  const canSeeNotifications = hasPermission(role, "TEAM_VIEW");

  const [legal, cmsStats, unreadCount, cmsActivity] = await Promise.all([
    legalContext ? getLegalDashboardData(legalContext, now) : Promise.resolve(null),
    canUseCms ? getDashboardStats() : Promise.resolve(null),
    canSeeNotifications ? countUnreadNotifications(current.admin.id) : Promise.resolve(0),
    canUseCms ? getRecentActivity(5) : Promise.resolve([]),
  ]);

  const cmsActions = [
    { label: "Add team member", href: "/admin/team/new", permission: "TEAM_CREATE" as const },
    { label: "Create insight", href: "/admin/insights", permission: "INSIGHT_CREATE" as const },
    { label: "New monthly report", href: "/admin/reports", permission: "REPORT_CREATE" as const },
    { label: "Add vacancy", href: "/admin/careers", permission: "CAREER_CREATE" as const },
  ].filter((action) => hasPermission(role, action.permission));

  const legalActions = legalContext ? [
    ...(hasLegalPermission(legalContext, "MATTER_MANAGE") ? [{ label: "Open a matter", href: "/admin/legal-operations/matters/new", detail: "Register a new engagement" }] : []),
    ...(hasLegalPermission(legalContext, "CLIENT_MANAGE") ? [{ label: "Register a client", href: "/admin/legal-operations/clients/new", detail: "Create a client record" }] : []),
    ...(hasLegalPermission(legalContext, "DIARY_MANAGE") ? [{ label: "Schedule an event", href: "/admin/legal-operations/diary/new", detail: "Add a hearing or deadline" }] : []),
    ...(hasLegalPermission(legalContext, "TASK_MANAGE") ? [{ label: "Create a task", href: "/admin/legal-operations/tasks/new", detail: "Assign work and a due date" }] : []),
    ...(hasLegalPermission(legalContext, "LEGAL_STAFF_MANAGE") ? [{ label: "Add staff", href: "/admin/legal-operations/staff/new", detail: "Update the personnel directory" }] : []),
  ] : [];

  const dateLine = formatDate(now, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const isLegalDashboard = legalContext !== null;

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7 pb-10">
      <section className="relative isolate overflow-hidden bg-[#061232] text-white shadow-[0_16px_45px_rgba(6,18,50,0.12)]">
        <div className="pointer-events-none absolute -right-20 -top-36 h-[26rem] w-[26rem] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-20 h-[19rem] w-[19rem] rounded-full border border-[#C7A66A]/20" />
        <div className="pointer-events-none absolute bottom-0 right-[17%] h-36 w-36 rotate-45 border border-white/10" />
        <div className="relative grid gap-8 px-6 py-7 sm:px-9 sm:py-9 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-3xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D4B77F]">Sure Path Attorneys <span className="mx-2 text-white/30">/</span> {isLegalDashboard ? "Firm operations" : "Administration"}</p>
            <h1 className="mt-4 font-serif text-3xl font-normal leading-tight tracking-[-0.025em] sm:text-4xl lg:text-5xl">
              {greeting(now)}, {firstName}.
              <span className="mt-1 block text-white/65">The work ahead, in focus.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-white/65">
              {isLegalDashboard
                ? "A considered view of today's priorities, the firm's commitments and the matters requiring attention."
                : "Your central workspace for the firm's digital presence, content and administration."}
            </p>
          </div>
          <div className="border-l border-[#C7A66A]/50 pl-5 lg:min-w-[205px]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Today · Africa/Lagos</p>
            <p className="mt-2 font-serif text-xl text-white sm:text-2xl">{dateLine}</p>
            <p className="mt-2 text-[11px] text-white/45">{role.replaceAll("_", " ")}</p>
          </div>
        </div>
        {legal && (
          <div className="relative grid grid-cols-2 gap-5 border-t border-white/10 bg-white/[0.035] px-6 py-5 sm:grid-cols-4 sm:px-9">
            <Metric label="Active matters" value={legal.activeMatters} note="Currently in progress" emphasis />
            <Metric label="Due today" value={legal.todayTaskCount} note="Open tasks with today's deadline" />
            <Metric label="Court diary" value={legal.upcomingDiaryCount} note="Scheduled over the next 14 days" />
            <Metric label="Overdue tasks" value={legal.overdueTaskCount} note="Open work past its due date" />
          </div>
        )}
      </section>

      {legalActions.length > 0 && (
        <section aria-label="Legal operations shortcuts">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Move work forward</p>
              <h2 className="mt-1 font-serif text-lg text-navy-900">Quick actions</h2>
            </div>
            <Link href="/admin/legal-operations" className="text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4">Operations overview ↗</Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {legalActions.map((action) => <QuickLink key={action.href} {...action} />)}
          </div>
        </section>
      )}

      {legal && (
        <>
          <section className="grid gap-6 xl:grid-cols-12">
            <div className="border border-line bg-white p-5 sm:p-6 xl:col-span-7">
              <SectionHeading eyebrow="The immediate docket" title="Today's priorities" href="/admin/legal-operations/tasks" />
              {legal.overdueTasks.length > 0 && (
                <div className="mb-4 border-l-2 border-red-600 bg-red-50/70 px-3 py-2">
                  <p className="text-xs font-semibold text-red-800">{legal.overdueTasks.length} overdue item{legal.overdueTasks.length === 1 ? "" : "s"} shown</p>
                  <ul className="mt-1 divide-y divide-red-100">
                    {legal.overdueTasks.map((task) => <TaskLine key={task.id} task={task} overdue />)}
                  </ul>
                </div>
              )}
              {legal.todayTasks.length > 0 ? (
                <ul className="divide-y divide-line">
                  {legal.todayTasks.map((task) => <TaskLine key={task.id} task={task} />)}
                </ul>
              ) : (
                <div className="border-t border-line py-8 text-center">
                  <p className="font-serif text-lg text-navy-900">A little breathing room.</p>
                  <p className="mt-1 text-xs text-ink-faint">No open tasks are due today.</p>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[11px] text-ink-faint">{legal.todayTaskCount ?? 0} task{legal.todayTaskCount === 1 ? "" : "s"} due today</span>
                <Link href="/admin/legal-operations/tasks" className="text-xs font-semibold text-gold-700 hover:text-navy-900">Open task register ↗</Link>
              </div>
            </div>

            <div className="border border-line bg-white p-5 sm:p-6 xl:col-span-5">
              <SectionHeading eyebrow="On the firm's calendar" title="Court diary" href="/admin/legal-operations/diary" />
              {legal.diaryEvents.length ? (
                <ol className="space-y-0">
                  {legal.diaryEvents.map((event) => (
                    <li key={event.id} className="relative border-t border-line py-4 first:border-t-0 first:pt-0">
                      <div className="flex gap-3">
                        <div className="w-[54px] shrink-0 border-r border-gold-500/50 pr-3 text-right">
                          <p className="font-serif text-xl leading-none text-navy-900">{formatDate(event.startsAt, { day: "2-digit" })}</p>
                          <p className="mt-1 text-[10px] uppercase tracking-wider text-ink-faint">{formatDate(event.startsAt, { month: "short" })}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold leading-snug text-navy-900">{event.title}</p>
                          <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-gold-700">{statusLabel(event.eventType)}</p>
                          <p className="mt-1 text-[11px] text-ink-soft">{formatDate(event.startsAt, { weekday: "short", hour: "2-digit", minute: "2-digit" })} · {[event.court?.name, event.court?.division, event.courtroom, event.location].filter(Boolean).join(" · ") || "Location to be confirmed"}</p>
                          {event.matter && <p className="mt-1 truncate text-[10px] text-ink-faint">{event.matter.referenceNumber} · {event.matter.title}</p>}
                          {event.assignedStaff && <p className="mt-1 text-[10px] text-ink-faint">Conducting: {event.assignedStaff.firstName} {event.assignedStaff.lastName}</p>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="border-t border-line py-8 text-center">
                  <p className="font-serif text-lg text-navy-900">No imminent engagements.</p>
                  <p className="mt-1 text-xs text-ink-faint">Scheduled events for the next fourteen days will appear here.</p>
                </div>
              )}
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-12">
            {legal.days.length > 0 && (
              <div className="border border-line bg-white p-5 sm:p-6 xl:col-span-7">
                <SectionHeading eyebrow="Workload rhythm" title="This week" href="/admin/legal-operations/tasks" linkLabel="Task register" />
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ink-soft">{legal.weekLabel} · Tasks by due date</p>
                  <div className="flex items-center gap-3 text-[10px] text-ink-faint">
                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-navy-800" /> Outstanding</span>
                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-gold-500" /> Completed</span>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-2" role="img" aria-label="Weekly task distribution, showing completed and outstanding tasks for each day">
                  {legal.days.map((day) => {
                    const max = Math.max(1, ...legal.days.map((item) => item.total));
                    const completedHeight = day.total ? Math.max(4, (day.completed / max) * 112) : 0;
                    const outstandingHeight = day.total ? Math.max(4, ((day.total - day.completed) / max) * 112) : 0;
                    return (
                      <div key={day.key} className="flex flex-col items-center">
                        <span className={"mb-2 text-[10px] font-semibold " + (day.isToday ? "text-gold-700" : "text-ink-faint")}>{day.total}</span>
                        <div className={"flex h-32 w-full max-w-[42px] flex-col justify-end overflow-hidden bg-sand " + (day.isToday ? "outline outline-1 outline-gold-500/60" : "")}>
                          <div className="w-full bg-gold-500" style={{ height: completedHeight + "px" }} />
                          <div className="w-full bg-navy-800" style={{ height: outstandingHeight + "px" }} />
                        </div>
                        <span className={"mt-2 text-[10px] " + (day.isToday ? "font-bold text-navy-900" : "text-ink-faint")}>{day.label}</span>
                        <span className={"mt-0.5 text-[10px] " + (day.isToday ? "font-semibold text-gold-700" : "text-ink-faint")}>{day.day}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <p className="text-[11px] text-ink-faint">{legal.days.reduce((sum, day) => sum + day.total, 0)} scheduled task deadlines this week</p>
                  <p className="text-[11px] text-ink-faint">{legal.days.reduce((sum, day) => sum + day.completed, 0)} completed</p>
                </div>
              </div>
            )}

            {legal.totalMatters !== null && (
              <div className="border border-line bg-white p-5 sm:p-6 xl:col-span-5">
                <SectionHeading eyebrow="Engagement overview" title="Matter portfolio" href="/admin/legal-operations/matters" />
                <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-4">
                  <div className="pr-3"><p className="font-serif text-2xl text-navy-900">{legal.totalMatters}</p><p className="mt-1 text-[10px] text-ink-faint">Accessible</p></div>
                  <div className="px-3"><p className="font-serif text-2xl text-navy-900">{legal.activeMatters}</p><p className="mt-1 text-[10px] text-ink-faint">Active</p></div>
                  <div className="pl-3"><p className="font-serif text-2xl text-navy-900">{legal.onHoldMatters}</p><p className="mt-1 text-[10px] text-ink-faint">On hold</p></div>
                </div>
                {legal.recentMatters.length ? (
                  <ul className="divide-y divide-line">
                    {legal.recentMatters.map((matter) => (
                      <li key={matter.id} className="py-3">
                        <Link href={"/admin/legal-operations/matters/" + matter.id} className="block hover:text-gold-700">
                          <div className="flex items-start justify-between gap-3">
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-navy-900">{matter.referenceNumber}</span>
                              <span className="mt-1 block truncate text-[11px] text-ink-soft">{matter.title}</span>
                              <span className="mt-1 block truncate text-[10px] text-ink-faint">{matter.client?.name ?? "Client not linked"}</span>
                            </span>
                            <span className="shrink-0 border border-line px-2 py-1 text-[9px] uppercase tracking-wider text-ink-soft">{statusLabel(matter.status)}</span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="py-7 text-xs text-ink-faint">No matters are available within your current access scope.</p>}
              </div>
            )}
          </section>

          {legal.recentActivities.length > 0 && (
            <section className="border border-line bg-white p-5 sm:p-6">
              <SectionHeading eyebrow="A record of progress" title="Recent matter activity" href="/admin/legal-operations/matters" />
              <div className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-5">
                {legal.recentActivities.map((item) => (
                  <div key={item.id} className="border-t border-line py-3">
                    <p className="text-xs font-semibold leading-snug text-navy-900">{item.summary}</p>
                    <p className="mt-2 text-[10px] text-ink-faint">{item.matter.referenceNumber} · {item.author?.name ?? "System"}</p>
                    <p className="mt-1 text-[10px] text-ink-faint">{formatDate(item.occurredAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {legal.totalMatters === null && legal.todayTaskCount === null && legal.upcomingDiaryCount === null && (
            <section className="flex flex-wrap items-center justify-between gap-4 border border-line bg-white p-5 sm:p-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Authorised workspace</p>
                <h2 className="mt-1 font-serif text-xl text-navy-900">Court & judicial directory</h2>
                <p className="mt-1 max-w-xl text-xs leading-5 text-ink-soft">Your current role is authorised to consult the firm's court and judicial officer records. Other legal modules remain restricted by your assigned permissions.</p>
              </div>
              <Link href="/admin/legal-operations/courts" className="border border-navy-900 bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800">Open court directory ↗</Link>
            </section>
          )}

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Additional legal operations figures">
            {legal.clientCount !== null && <div className="border border-line bg-[#F7F5EF] px-4 py-4"><p className="text-[10px] uppercase tracking-wider text-ink-faint">Client records</p><p className="mt-1 font-serif text-2xl text-navy-900">{legal.clientCount}</p></div>}
            {legal.staffCount !== null && <div className="border border-line bg-[#F7F5EF] px-4 py-4"><p className="text-[10px] uppercase tracking-wider text-ink-faint">Active personnel</p><p className="mt-1 font-serif text-2xl text-navy-900">{legal.staffCount}</p></div>}
            {legal.upcomingDiaryCount !== null && <div className="border border-line bg-[#F7F5EF] px-4 py-4"><p className="text-[10px] uppercase tracking-wider text-ink-faint">Upcoming engagements</p><p className="mt-1 font-serif text-2xl text-navy-900">{legal.upcomingDiaryCount}</p></div>}
            {legal.overdueTaskCount !== null && <div className="border border-line bg-[#F7F5EF] px-4 py-4"><p className="text-[10px] uppercase tracking-wider text-ink-faint">Outstanding overdue</p><p className="mt-1 font-serif text-2xl text-navy-900">{legal.overdueTaskCount}</p></div>}
          </section>
        </>
      )}

      {cmsStats && (
        <section className="border-t border-line pt-7">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Digital presence</p>
              <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Website & content administration</h2>
              <p className="mt-1 text-xs text-ink-faint">The public-facing work of the firm, alongside legal operations.</p>
            </div>
            {hasPermission(role, "ENQUIRY_VIEW") && <Link href="/admin/analytics" className="text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4">View analytics ↗</Link>}
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="border border-line bg-white px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Open enquiries</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.openEnquiries}</p></div>
            <div className="border border-line bg-white px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Unassigned enquiries</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.unassignedEnquiries}</p></div>
            <div className="border border-line bg-white px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Follow-ups due</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.followUpDue}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {[
              ["Published insights", cmsStats.insightsPublished],
              ["Draft insights", cmsStats.insightsDraft],
              ["Website team", cmsStats.teamMembers],
              ["Practice areas", cmsStats.practiceAreas],
              ["Monthly reports", cmsStats.monthlyReports],
              ["Open vacancies", cmsStats.openCareers],
              ["Applications", cmsStats.totalApplications],
              ["Pending review", cmsStats.pendingApplications],
            ].map(([label, value]) => (
              <div key={String(label)} className="border border-line bg-white px-3 py-3">
                <p className="text-[9px] font-semibold uppercase leading-snug tracking-wider text-ink-faint">{label}</p>
                <p className="mt-2 font-serif text-2xl text-navy-900">{Number(value).toLocaleString("en-NG")}</p>
              </div>
            ))}
          </div>
          {cmsActions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {cmsActions.map((action) => <Link key={action.href} href={action.href} className="border border-line bg-white px-3 py-2 text-xs font-medium text-navy-900 transition-colors hover:border-gold-500">{action.label} ↗</Link>)}
            </div>
          )}
          {cmsActivity.length > 0 && (
            <div className="mt-5 border border-line bg-white p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Administrative record</p>
              <h3 className="mt-1 font-serif text-lg text-navy-900">Recent website activity</h3>
              <div className="mt-3 grid gap-x-6 sm:grid-cols-2 xl:grid-cols-5">
                {cmsActivity.map((entry) => (
                  <div key={entry.id} className="border-t border-line py-3">
                    <p className="text-xs font-semibold text-navy-900">{auditActionLabel(entry.action)} <span className="font-normal text-ink-faint">· {auditEntityLabel(entry.entityType)}</span></p>
                    <p className="mt-1 text-[10px] text-ink-faint">{entry.actorName ?? "System"} · {formatRelativeTime(entry.createdAt.toISOString())}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[10px] text-ink-faint">
        <span>Sure Path Attorneys · Internal workspace</span>
        <span>All dates and times are displayed in Africa/Lagos.</span>
        {unreadCount > 0 && <Link href="/admin/notifications" className="font-semibold text-gold-700">{unreadCount} unread notification{unreadCount === 1 ? "" : "s"} ↗</Link>}
      </footer>
    </div>
  );
}
