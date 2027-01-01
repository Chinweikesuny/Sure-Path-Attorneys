import Link from "next/link";
import type { LegalStaffRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  getLegalAccess,
  hasLegalPermission,
  matterScopeWhere,
  diaryScopeWhere,
  taskScopeWhere,
  type LegalAccessContext,
} from "@/lib/auth/legal-access";
import { legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";
import { db } from "@/lib/db";
import { getDashboardStats } from "@/lib/admin/dashboard";
import { countUnreadNotifications } from "@/lib/notifications/service";
import { DashboardAutoRefresh } from "@/components/admin/dashboard-auto-refresh";
import { PersonalTodoPopup } from "@/components/admin/personal-todo-popup";
import {
  markDashboardDiaryEventPerformed,
  markDashboardTaskPerformed,
} from "./dashboard-activity-actions";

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
  completedAt: Date | null;
  matter: { id: string; number: string; title: string } | null;
  assignee: { name: string } | null;
};

type WeekDiaryRow = {
  id: string;
  title: string;
  eventType: string;
  status: string;
  startAt: Date;
  endAt: Date | null;
  allDay: boolean;
  location: string | null;
  courtroom: string | null;
  performedAt?: Date;
  matter: { number: string; title: string } | null;
  court: { name: string; location: string | null } | null;
  assignedStaff: { firstName: string; lastName: string } | null;
};

type WeekAgendaItem = {
  id: string;
  kind: "DIARY" | "TASK";
  category: string;
  title: string;
  timeLabel: string;
  sortAt: number;
  status: string;
  detail: string;
  meta: string | null;
  href: string;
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
  return ({ URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as Record<string, number>)[priority] ?? 4;
}

function statusLabel(value: string): string {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function getLegalDashboardData(current: LegalAccessContext, now: Date) {
  const todayKey = dateKey(now);
  const tomorrowKey = shiftDateKey(todayKey, 1);
  const weekStartKey = todayKey;
  const weekEndKey = shiftDateKey(weekStartKey, 7);

  const todayStart = lagosMidnight(todayKey);
  const tomorrowStart = lagosMidnight(tomorrowKey);
  const weekStart = lagosMidnight(weekStartKey);
  const weekEnd = lagosMidnight(weekEndKey);

  const canMatters = hasLegalPermission(current, "MATTER_VIEW");
  const canClients = hasLegalPermission(current, "CLIENT_VIEW");
  const canStaff = hasLegalPermission(current, "LEGAL_STAFF_VIEW");
  const canTasks = hasLegalPermission(current, "TASK_VIEW");
  const canDiary = hasLegalPermission(current, "DIARY_VIEW");

  const matterWhere = matterScopeWhere(current);
  const taskWhere = taskScopeWhere(current);
  const diaryWhere = diaryScopeWhere(current);

  const taskSelect = {
    id: true,
    title: true,
    status: true,
    priority: true,
    dueAt: true,
    completedAt: true,
    matter: { select: { id: true, number: true, title: true } },
    assignee: { select: { name: true } },
  } as const;

  const diarySelect = {
    id: true,
    title: true,
    eventType: true,
    status: true,
    startAt: true,
    endAt: true,
    allDay: true,
    location: true,
    courtroom: true,
    matter: { select: { id: true, number: true, title: true } },
    court: { select: { name: true, location: true } },
    assignedStaff: { select: { firstName: true, lastName: true } },
  } as const;

  const [
    activeMatters,
    totalMatters,
    onHoldMatters,
    clientCount,
    staffCount,
    todayTaskCount,
    overdueTaskCount,
    weekTaskRows,
    weekDiaryRows,
    todayTasks,
    todayCompletedTasks,
    overdueTasks,
    todayDiaryRows,
    diaryCompletionLogs,
    recentMatters,
  ] = await Promise.all([
    canMatters
      ? db.matter.count({ where: { AND: [matterWhere, { status: "ACTIVE" }] } })
      : Promise.resolve(null),
    canMatters
      ? db.matter.count({ where: matterWhere })
      : Promise.resolve(null),
    canMatters
      ? db.matter.count({ where: { AND: [matterWhere, { status: "ON_HOLD" }] } })
      : Promise.resolve(null),
    canClients ? db.client.count() : Promise.resolve(null),
    canStaff
      ? db.legalStaff.count({ where: { status: "ACTIVE" } })
      : Promise.resolve(null),
    canTasks
      ? db.activities.count({
          where: {
            AND: [
              taskWhere,
              {
                kind: "TASK",
                status: { in: [...OPEN_TASK_STATUSES] },
                dueAt: { gte: todayStart, lt: tomorrowStart },
              },
            ],
          },
        })
      : Promise.resolve(null),
    canTasks
      ? db.activities.count({
          where: {
            AND: [
              taskWhere,
              {
                kind: "TASK",
                status: { in: [...OPEN_TASK_STATUSES] },
                dueAt: { lt: todayStart },
              },
            ],
          },
        })
      : Promise.resolve(null),
    canTasks
      ? db.activities.findMany({
          where: {
            AND: [
              taskWhere,
              {
                kind: "TASK",
                dueAt: { gte: weekStart, lt: weekEnd },
              },
            ],
          },
          orderBy: { dueAt: "asc" },
          select: taskSelect,
        })
      : Promise.resolve([] as TaskRow[]),
    canDiary
      ? db.calendar_events.findMany({
          where: {
            AND: [
              diaryWhere,
              {
                status: { not: "CANCELLED" },
                startAt: { gte: weekStart, lt: weekEnd },
              },
            ],
          },
          orderBy: { startAt: "asc" },
          select: diarySelect,
        })
      : Promise.resolve([] as WeekDiaryRow[]),
    canTasks
      ? db.activities.findMany({
          where: {
            AND: [
              taskWhere,
              {
                kind: "TASK",
                status: { in: [...OPEN_TASK_STATUSES] },
                dueAt: { gte: todayStart, lt: tomorrowStart },
              },
            ],
          },
          orderBy: { dueAt: "asc" },
          take: 50,
          select: taskSelect,
        })
      : Promise.resolve([] as TaskRow[]),
    canTasks
        ? db.activities.findMany({
            where: {
              AND: [
                taskWhere,
                {
                  kind: "TASK",
                  status: "COMPLETED",
                  completedAt: { gte: todayStart, lt: tomorrowStart },
                },
              ],
            },
            orderBy: { completedAt: "desc" },
            take: 50,
            select: taskSelect,
          })
        : Promise.resolve([] as TaskRow[]),
    canTasks
      ? db.activities.findMany({
          where: {
            AND: [
              taskWhere,
              {
                kind: "TASK",
                status: { in: [...OPEN_TASK_STATUSES] },
                dueAt: { lt: todayStart },
              },
            ],
          },
          orderBy: { dueAt: "asc" },
          take: 50,
          select: taskSelect,
        })
      : Promise.resolve([] as TaskRow[]),
    canDiary
      ? db.calendar_events.findMany({
          where: {
            AND: [
              diaryWhere,
              {
                status: { in: ["SCHEDULED", "ADJOURNED"] },
                startAt: { gte: todayStart, lt: tomorrowStart },
              },
            ],
          },
          orderBy: { startAt: "asc" },
          take: 100,
          select: diarySelect,
        })
      : Promise.resolve([] as WeekDiaryRow[]),
    canDiary
      ? db.auditLog.findMany({
          where: {
            action: "DIARY_EVENT_COMPLETED",
            entityType: "CalendarEvent",
            entityId: { not: null },
            createdAt: { gte: todayStart, lt: tomorrowStart },
          },
          orderBy: { createdAt: "desc" },
          select: { entityId: true, createdAt: true },
        })
      : Promise.resolve([]),
    canMatters
      ? db.matter.findMany({
          where: matterWhere,
          orderBy: { updatedAt: "desc" },
          take: 15,
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            updatedAt: true,
            client: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const diaryPerformedAt = new Map(
    diaryCompletionLogs.map((entry) => [entry.entityId!, entry.createdAt]),
  );
  const todayPerformedDiaryRows = diaryPerformedAt.size > 0
    ? (await db.calendar_events.findMany({
        where: {
          AND: [
            diaryWhere,
            {
              id: { in: [...diaryPerformedAt.keys()] },
              status: "COMPLETED",
            },
          ],
        },
        orderBy: { updatedAt: "desc" },
        select: diarySelect,
      })).map((event) => ({ ...event, performedAt: diaryPerformedAt.get(event.id)! }))
    : [] as (WeekDiaryRow & { performedAt: Date })[];

  const weekSchedule = canTasks || canDiary
    ? Array.from({ length: 7 }, (_, index) => {
        const key = shiftDateKey(weekStartKey, index);
        const items: WeekAgendaItem[] = [];

        if (canDiary) {
          for (const event of weekDiaryRows) {
            if (dateKey(event.startAt) !== key) continue;
            const venue = event.court?.name ?? event.location ?? event.courtroom ?? event.court?.location ?? null;
            items.push({
              id: "diary-" + event.id,
              kind: "DIARY",
              category: statusLabel(event.eventType),
              title: event.title,
              timeLabel: event.allDay
                ? "All day"
                : formatDate(event.startAt, { hour: "2-digit", minute: "2-digit" }) +
                  (event.endAt ? " â€“ " + formatDate(event.endAt, { hour: "2-digit", minute: "2-digit" }) : ""),
              sortAt: event.allDay ? lagosMidnight(key).getTime() : event.startAt.getTime(),
              status: event.status,
              detail: event.matter ? event.matter.number + " Â· " + event.matter.title : "Firm-wide engagement",
              meta: [
                venue,
                event.assignedStaff ? event.assignedStaff.firstName + " " + event.assignedStaff.lastName : null,
              ].filter(Boolean).join(" Â· ") || null,
              href: "/admin/legal-operations/diary",
            });
          }
        }

        if (canTasks) {
          for (const task of weekTaskRows) {
            if (!task.dueAt || dateKey(task.dueAt) !== key) continue;
            items.push({
              id: "task-" + task.id,
              kind: "TASK",
              category: task.priority === "URGENT" || task.priority === "HIGH"
                ? statusLabel(task.priority) + " priority"
                : "Task",
              title: task.title,
              timeLabel: formatDate(task.dueAt, { hour: "2-digit", minute: "2-digit" }),
              sortAt: task.dueAt.getTime(),
              status: task.status,
              detail: task.matter ? task.matter.number + " Â· " + task.matter.title : "General firm task",
              meta: task.assignee ? "Assignee: " + task.assignee.name : "Unassigned",
              href: "/admin/legal-operations/tasks",
            });
          }
        }

        items.sort((a, b) => a.sortAt - b.sortAt || (a.kind === "DIARY" ? -1 : 1) - (b.kind === "DIARY" ? -1 : 1));

        return {
          key,
          label: formatDate(lagosMidnight(key), { weekday: "long" }),
          shortLabel: formatDate(lagosMidnight(key), { weekday: "short" }),
          dateLabel: formatDate(lagosMidnight(key), { day: "numeric", month: "short" }),
          isToday: key === todayKey,
          items,
        };
      })
    : [];

  return {
    activeMatters,
    totalMatters,
    onHoldMatters,
    clientCount,
    staffCount,
    todayTaskCount,
    overdueTaskCount,
    todayDiaryCount: canDiary ? todayDiaryRows.length : null,
    todayTasks: [...todayTasks].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority)),
    todayCompletedTasks,
    overdueTasks,
    todayDiaryRows,
    todayPerformedDiaryRows,
    recentMatters,
    canDiary,
    canTasks,
    canManageDiary: hasLegalPermission(current, "DIARY_MANAGE"),
    canManageTasks: hasLegalPermission(current, "TASK_MANAGE"),
    canMatters,
    weekSchedule,
    weekEventCount: weekDiaryRows.length,
    weekTaskCount: weekTaskRows.length,
    weekLabel:
      formatDate(weekStart, { day: "numeric", month: "short" }) +
      " â€“ " +
      formatDate(lagosMidnight(shiftDateKey(weekEndKey, -1)), { day: "numeric", month: "short", year: "numeric" }),
  };
}

function Metric({ label, value, note, emphasis = false }: { label: string; value: number | null; note: string; emphasis?: boolean }) {
  if (value === null) return null;
  return (
    <div className={"relative overflow-hidden rounded-xl border px-4 py-4 " + (emphasis ? "border-[#C7A66A]/55 bg-[#C7A66A]/[0.10]" : "border-white/10 bg-white/[0.045]")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className={"h-1.5 w-1.5 rounded-full " + (emphasis ? "bg-[#D4B77F]" : "bg-white/35")} aria-hidden="true" />
        <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-white/60">{label}</p>
      </div>
      <p className="mt-2 font-serif text-3xl leading-none text-white sm:text-4xl">{value.toLocaleString("en-NG")}</p>
      <p className="mt-2 text-[10px] leading-4 text-white/55">{note}</p>
    </div>
  );
}

function SectionHeading({ eyebrow, title, href, linkLabel = "View all" }: { eyebrow: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">{title}</h2>
      </div>
      {href && <Link href={href} className="shrink-0 text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4 hover:text-gold-700">{linkLabel} <span aria-hidden="true">â†’</span></Link>}
    </div>
  );
}

function TaskLine({ task, overdue = false, canManage }: { task: TaskRow; overdue?: boolean; canManage: boolean }) {
  const assignee = task.assignee?.name ?? "Unassigned";
  const href = task.matter ? "/admin/legal-operations/matters/" + task.matter.id : "/admin/legal-operations/tasks";

  return (
    <li className="border-t border-line/80 py-2 first:border-t-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Link href={href} className="group -mx-2 flex min-w-0 flex-1 gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-sand/65">
          <span
            className={
              "mt-1.5 h-2 w-2 shrink-0 rounded-full " +
              (task.priority === "URGENT"
                ? "bg-red-600"
                : task.priority === "HIGH"
                  ? "bg-amber-600"
                  : "bg-[#B89A62]")
            }
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-snug text-navy-900">{task.title}</p>
            <p className="mt-1 truncate text-[11px] text-ink-faint">
              {task.matter ? task.matter.number + " Â· " + task.matter.title : "Firm task"} Â· {assignee}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className={"text-[11px] font-semibold " + (overdue ? "text-red-700" : "text-ink-soft")}>
              {task.dueAt
                ? overdue
                  ? formatDate(task.dueAt, { day: "numeric", month: "short" })
                  : formatDate(task.dueAt, { hour: "2-digit", minute: "2-digit" })
                : "No time"}
            </p>
            <p className="mt-1 text-[10px] text-ink-faint">{statusLabel(task.priority)} Â· {statusLabel(task.status)}</p>
          </div>
        </Link>
        {canManage && (
          <form action={markDashboardTaskPerformed} className="shrink-0">
            <input type="hidden" name="taskId" value={task.id} />
            <button type="submit" className="rounded-lg border border-gold-500/50 bg-white px-2.5 py-2 text-[10px] font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-white">
              Mark performed
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

function DiaryLine({ event, canManage }: { event: WeekDiaryRow; canManage: boolean }) {
  const venue = event.court?.name ?? event.location ?? event.courtroom ?? event.court?.location ?? "Venue to be confirmed";
  const staff = event.assignedStaff ? event.assignedStaff.firstName + " " + event.assignedStaff.lastName : null;

  return (
    <li className="border-t border-line/80 py-2 first:border-t-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Link href="/admin/legal-operations/diary" className="group -mx-2 flex min-w-0 flex-1 gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-sand/65">
          <div className="w-20 shrink-0 border-r border-gold-500/40 pr-3 sm:w-24">
            <p className="text-xs font-semibold text-navy-900">
              {event.allDay ? "All day" : formatDate(event.startAt, { hour: "2-digit", minute: "2-digit" })}
            </p>
            {!event.allDay && event.endAt && (
              <p className="mt-0.5 text-[10px] text-ink-faint">to {formatDate(event.endAt, { hour: "2-digit", minute: "2-digit" })}</p>
            )}
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-gold-700">{statusLabel(event.eventType)}</p>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="text-sm font-semibold leading-snug text-navy-900 group-hover:text-gold-700">{event.title}</p>
              {event.status !== "SCHEDULED" && (
                <span className="shrink-0 border border-line bg-sand px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-ink-soft">
                  {statusLabel(event.status)}
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-[11px] text-ink-soft">
              {event.matter ? event.matter.number + " Â· " + event.matter.title : "Firm-wide engagement"}
            </p>
            <p className="mt-0.5 truncate text-[10px] text-ink-faint">{staff ? venue + " Â· " + staff : venue}</p>
          </div>
        </Link>
        {canManage && (
          <form action={markDashboardDiaryEventPerformed} className="shrink-0">
            <input type="hidden" name="eventId" value={event.id} />
            <button type="submit" className="rounded-lg border border-gold-500/50 bg-white px-2.5 py-2 text-[10px] font-semibold text-navy-900 transition-colors hover:bg-navy-900 hover:text-white">
              Mark performed
            </button>
          </form>
        )}
      </div>
    </li>
  );
}

function QuickLink({ href, label, detail }: { href: string; label: string; detail: string }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line/80 bg-white px-4 py-3.5 shadow-[0_2px_8px_rgba(6,18,50,0.025)] transition-all hover:-translate-y-0.5 hover:border-gold-500 hover:shadow-md">
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-navy-900">{label}</span>
        <span className="mt-0.5 block truncate text-[10px] text-ink-faint">{detail}</span>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-sand/70 text-sm text-gold-700 transition-all group-hover:border-gold-500 group-hover:bg-navy-900 group-hover:text-white" aria-hidden="true">â†’</span>
    </Link>
  );
}

export default async function AdminDashboardPage() {
  const current = await requireAdmin();
  const now = new Date();
  const role = current.admin.role;
  const firstName = current.admin.name.split(/\s+/)[0] || "Counsel";

  const legalAccess = await getLegalAccess(current);
  if (!legalAccess && role === "LEGAL_USER") redirect("/admin/unauthorized");
  const legalRole: LegalStaffRole | "SUPER_ADMIN" | null = legalAccess?.legalRole ?? null;

  const legalEntryPermission = allowsLegalRole(legalRole, "MATTER_VIEW")
    ? "MATTER_VIEW"
    : allowsLegalRole(legalRole, "COURT_VIEW")
      ? "COURT_VIEW"
      : allowsLegalRole(legalRole, "TASK_VIEW")
        ? "TASK_VIEW"
        : null;
  const legalContext =
    legalAccess && legalEntryPermission && hasLegalPermission(legalAccess, legalEntryPermission)
      ? legalAccess
      : null;
  const canUseCms = hasPermission(role, "TEAM_VIEW");
  const canSeeNotifications = hasPermission(role, "TEAM_VIEW");
  const canSeeAudit = hasPermission(role, "AUDIT_VIEW");

  const [legal, cmsStats, unreadCount, personalTodos] = await Promise.all([
    legalContext ? getLegalDashboardData(legalContext, now) : Promise.resolve(null),
    canUseCms ? getDashboardStats() : Promise.resolve(null),
    canSeeNotifications ? countUnreadNotifications(current.admin.id) : Promise.resolve(0),
    db.personalTodo
      .findMany({
        where: { adminUserId: current.admin.id },
        orderBy: { createdAt: "desc" },
        select: { id: true, text: true, done: true },
      })
      .catch((error: unknown) => {
        if (error && typeof error === "object" && "code" in error && error.code === "P2021") {
          return [] as { id: string; text: string; done: boolean }[];
        }
        throw error;
      }),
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
  const showDirectoryCard = legal !== null && (legal.clientCount !== null || legal.staffCount !== null || canSeeAudit);

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-8 pb-12">
      <section className="relative isolate overflow-hidden rounded-2xl border border-white/10 bg-[#061232] text-white shadow-[0_18px_48px_rgba(6,18,50,0.14)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(199,166,106,0.15),transparent_46%)]" />
        <div className="pointer-events-none absolute -right-20 -top-36 h-[26rem] w-[26rem] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-20 h-[19rem] w-[19rem] rounded-full border border-[#C7A66A]/20" />
        <div className="pointer-events-none absolute bottom-0 right-[17%] h-36 w-36 rotate-45 border border-white/10" />
        <div className="relative grid gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[1fr_auto] lg:items-end lg:px-10">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.045] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#D4B77F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D4B77F]" aria-hidden="true" />
              Sure Path Attorneys <span className="text-white/30">/</span> {isLegalDashboard ? "Firm operations" : "Administration"}
            </p>
            <h1 className="mt-4 font-serif text-3xl font-normal leading-tight tracking-[-0.025em] sm:text-4xl lg:text-5xl">
              {greeting(now)}, {firstName}.
              <span className="mt-1 block text-white/65">The work ahead, in focus.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-white/65">
              {isLegalDashboard
                ? "A considered view of what the firm has today, its commitments for the week and the matters requiring attention."
                : "Your central workspace for the firm's digital presence, content and administration."}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.045] p-4 sm:p-5 lg:min-w-[230px]">
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-white/50">Today Â· Africa/Lagos</p>
            <p className="mt-2 font-serif text-xl leading-snug text-white sm:text-2xl">{dateLine}</p>
            <p className="mt-2 text-[10px] text-white/50">{role.replaceAll("_", " ")}</p>
            <DashboardAutoRefresh />
          </div>
        </div>
        {legal && (
          <div className="relative grid grid-cols-2 gap-3 border-t border-white/10 bg-[#07183A]/55 px-5 py-5 sm:grid-cols-4 sm:gap-4 sm:px-8 lg:px-10">
            <Metric label="Active matters" value={legal.activeMatters} note="Currently in progress" emphasis />
            <Metric label="Due today" value={legal.todayTaskCount} note="Open tasks with today's deadline" />
            <Metric label="Diary today" value={legal.todayDiaryCount} note="Engagements on today's court diary" />
            <Metric label="Overdue tasks" value={legal.overdueTaskCount} note="Open work past its due date" />
          </div>
        )}
      </section>

      {legalActions.length > 0 && (
        <section aria-label="Legal operations shortcuts">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-gold-700">Move work forward</p>
              <h2 className="mt-1 font-serif text-xl text-navy-900">Quick actions</h2>
            </div>
            <p className="text-xs text-ink-faint">Shortcuts tailored to your role</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {legalActions.map((action) => <QuickLink key={action.href} {...action} />)}
          </div>
        </section>
      )}

      {legal && (
        <>
          {(legal.canTasks || legal.canDiary) && (
            <section className="rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-7" aria-label="Today's priorities and activity">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-line/80 pb-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">The immediate docket</p>
                  <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Today&apos;s priorities &amp; activity</h2>
                  <p className="mt-1 text-xs text-ink-faint">What the firm has today â€” priority tasks, deadlines and court diary engagements.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-navy-800">
                  {legal.canDiary && <Link href="/admin/legal-operations/diary" className="underline decoration-gold-500 underline-offset-4 hover:text-gold-700">Court diary â†’</Link>}
                  {legal.canTasks && <Link href="/admin/legal-operations/tasks" className="underline decoration-gold-500 underline-offset-4 hover:text-gold-700">Task register â†’</Link>}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {legal.canTasks && (
                  <div className="min-w-0 lg:col-span-6">
                    <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/80 pb-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-900">Today&apos;s priorities</p>
                      <span className="text-[10px] font-medium text-ink-faint">
                        {legal.todayTaskCount ?? 0} due today{legal.overdueTaskCount ? " Â· " + legal.overdueTaskCount + " overdue" : ""}
                      </span>
                    </div>
                    <div className="max-h-[26rem] overflow-y-auto pr-1">
                      {legal.overdueTasks.length > 0 && (
                        <div className="mb-4 border-l-2 border-red-600 bg-red-50/70 px-3 py-2">
                          <p className="text-[9px] font-semibold uppercase tracking-wider text-red-800">Overdue Â· requires immediate attention</p>
                          <ul>{legal.overdueTasks.map((task) => <TaskLine key={task.id} task={task} overdue canManage={legal.canManageTasks} />)}</ul>
                        </div>
                      )}
                      {legal.todayTasks.length > 0 ? (
                        <ul>{legal.todayTasks.map((task) => <TaskLine key={task.id} task={task} canManage={legal.canManageTasks} />)}</ul>
                      ) : (
                        <p className="py-8 text-center text-xs text-ink-faint">
                          {legal.overdueTasks.length > 0 ? "No further tasks are due today." : "No open tasks are due today and nothing is overdue."}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {legal.canDiary && (
                  <div className={"min-w-0 " + (legal.canTasks ? "border-t border-line pt-5 lg:col-span-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0" : "lg:col-span-12")}>
                    <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-900">Today&apos;s activity Â· on the court diary</p>
                      <span className="text-[10px] font-medium text-ink-faint">{legal.todayDiaryCount ?? 0} scheduled</span>
                    </div>
                    <div className="max-h-[26rem] overflow-y-auto pr-1">
                      {legal.todayDiaryRows.length > 0 ? (
                        <ol>{legal.todayDiaryRows.map((event) => <DiaryLine key={event.id} event={event} canManage={legal.canManageDiary} />)}</ol>
                      ) : (
                        <div className="rounded-xl bg-sand/45 px-4 py-8 text-center">
                          <p className="font-serif text-lg text-navy-900">A clear diary for today.</p>
                          <p className="mt-1 text-xs text-ink-faint">No hearings, filings or appointments are scheduled on today&apos;s court diary.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {(legal.canTasks || legal.canDiary) && (
                <section className="mt-7 rounded-xl border border-gold-500/35 bg-[#FCFBF7] p-4 sm:p-5" aria-label="Today's performed activity">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-gold-500/20 pb-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-[#D4B77F]" aria-hidden="true">âœ“</span>
                      <div>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gold-700">Completed today</p>
                        <h3 className="mt-0.5 font-serif text-lg text-navy-900">Today&apos;s performed activity</h3>
                        <p className="mt-0.5 text-[11px] text-ink-faint">A record of tasks and diary engagements marked performed today.</p>
                      </div>
                    </div>
                    <span className="rounded-full border border-gold-500/30 bg-white px-3 py-1 text-[10px] font-semibold text-navy-900">
                      {(legal.canTasks ? legal.todayCompletedTasks.length : 0) +
                        (legal.canDiary ? legal.todayPerformedDiaryRows.length : 0)} completed
                    </span>
                  </div>

                  {(legal.todayCompletedTasks.length > 0 || legal.todayPerformedDiaryRows.length > 0) ? (
                    <div className="grid gap-5 lg:grid-cols-2">
                      {legal.canTasks && (
                        <div>
                          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Tasks completed</p>
                          {legal.todayCompletedTasks.length > 0 ? (
                            <ul className="divide-y divide-line/70">
                              {legal.todayCompletedTasks.map((task) => (
                                <li key={task.id} className="flex items-start gap-2.5 py-3 first:pt-0">
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] text-emerald-800" aria-hidden="true">âœ“</span>
                                  <div className="min-w-0 flex-1">
                                    <Link href={task.matter ? "/admin/legal-operations/matters/" + task.matter.id : "/admin/legal-operations/tasks"} className="text-xs font-semibold text-navy-900 hover:text-gold-700">{task.title}</Link>
                                    <p className="mt-0.5 truncate text-[10px] text-ink-faint">{task.matter ? task.matter.number + " Â· " + task.matter.title : "Firm task"}</p>
                                  </div>
                                  <span className="shrink-0 text-[10px] text-ink-faint">{task.completedAt ? formatDate(task.completedAt, { hour: "2-digit", minute: "2-digit" }) : ""}</span>
                                </li>
                              ))}
                            </ul>
                          ) : <p className="rounded-lg bg-white/70 px-3 py-4 text-center text-[10px] text-ink-faint">No tasks marked performed today.</p>}
                        </div>
                      )}
                      {legal.canDiary && (
                        <div className={legal.canTasks ? "border-t border-line/70 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0" : ""}>
                          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Diary engagements completed</p>
                          {legal.todayPerformedDiaryRows.length > 0 ? (
                            <ul className="divide-y divide-line/70">
                              {legal.todayPerformedDiaryRows.map((event) => (
                                <li key={event.id} className="flex items-start gap-2.5 py-3 first:pt-0">
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] text-emerald-800" aria-hidden="true">âœ“</span>
                                  <div className="min-w-0 flex-1">
                                    <Link href="/admin/legal-operations/diary" className="text-xs font-semibold text-navy-900 hover:text-gold-700">{event.title}</Link>
                                    <p className="mt-0.5 truncate text-[10px] text-ink-faint">{event.matter ? event.matter.number + " Â· " + event.matter.title : "Firm-wide engagement"}</p>
                                  </div>
                                  <span className="shrink-0 text-[10px] text-ink-faint">{event.performedAt ? formatDate(event.performedAt, { hour: "2-digit", minute: "2-digit" }) : ""}</span>
                                </li>
                              ))}
                            </ul>
                          ) : <p className="rounded-lg bg-white/70 px-3 py-4 text-center text-[10px] text-ink-faint">No diary engagements marked performed today.</p>}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-line bg-white/65 px-4 py-6 text-center text-xs text-ink-faint">
                      Completed work will appear here as soon as it is marked performed.
                    </p>
                  )}
                </section>
              )}
            </section>
          )}

          {legal.weekSchedule.length > 0 && (
            <section className="rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-7" aria-label="Week activity">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-line/80 pb-4">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-gold-700">{legal.weekLabel}</p>
                  <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Week activity</h2>
                  <p className="mt-1 text-xs text-ink-faint">Upcoming court diary engagements and task deadlines from today onward.</p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-navy-800">
                  {legal.canDiary && <Link href="/admin/legal-operations/diary" className="underline decoration-gold-500 underline-offset-4 hover:text-gold-700">Court diary â†’</Link>}
                  {legal.canTasks && <Link href="/admin/legal-operations/tasks" className="underline decoration-gold-500 underline-offset-4 hover:text-gold-700">Task register â†’</Link>}
                </div>
              </div>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-sand/45 px-3 py-2.5 text-[11px] text-ink-soft">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {legal.canDiary && <span><strong className="font-semibold text-navy-900">{legal.weekEventCount}</strong> court diary engagement{legal.weekEventCount === 1 ? "" : "s"}</span>}
                  {legal.canTasks && <span><strong className="font-semibold text-navy-900">{legal.weekTaskCount}</strong> task deadline{legal.weekTaskCount === 1 ? "" : "s"}</span>}
                </div>
                <div className="flex items-center gap-3 text-[10px] text-ink-faint">
                  {legal.canDiary && <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-navy-800" /> Diary &amp; engagements</span>}
                  {legal.canTasks && <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-gold-500" /> Task deadlines</span>}
                </div>
              </div>

              <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                {legal.weekSchedule.map((day) => (
                  <div key={day.key} className={"overflow-hidden rounded-xl border shadow-[0_2px_8px_rgba(6,18,50,0.025)] " + (day.isToday ? "border-gold-500 bg-[#FCFBF7]" : "border-line bg-sand/45")}>
                    <div className={"flex items-center justify-between gap-2 border-b px-3 py-2.5 " + (day.isToday ? "border-gold-500 bg-navy-900 text-white" : "border-line bg-white/80 text-navy-900")}>
                      <div>
                        <p className={"text-[10px] font-semibold uppercase tracking-wider " + (day.isToday ? "text-[#D4B77F]" : "text-ink-faint")}>
                          {day.shortLabel}{day.isToday ? " Â· Today" : ""}
                        </p>
                        <p className="mt-0.5 font-serif text-base leading-tight">{day.dateLabel}</p>
                      </div>
                      <span className={"text-xs font-semibold " + (day.isToday ? "text-white/70" : "text-ink-faint")}>{day.items.length}</span>
                    </div>

                    {day.items.length > 0 ? (
                      <ol className="max-h-[24rem] space-y-2 overflow-y-auto overscroll-contain pr-1 p-2">
                        {day.items.map((item) => {
                          const isDone = item.status === "COMPLETED" || item.status === "CANCELLED" || item.status === "ADJOURNED";
                          const showStatus = item.status !== "SCHEDULED" && item.status !== "TODO";
                          return (
                            <li key={item.id}>
                              <Link
                                href={item.href}
                                className={"block rounded-lg border border-line/80 bg-white p-2.5 shadow-[0_1px_4px_rgba(6,18,50,0.025)] transition-all hover:-translate-y-0.5 hover:border-gold-500 hover:shadow-sm " + (isDone ? "opacity-65" : "")}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className={"text-[9px] font-semibold uppercase tracking-wider " + (item.kind === "DIARY" ? "text-navy-800" : "text-gold-700")}>
                                    {item.category}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-semibold text-navy-900">{item.timeLabel}</span>
                                </div>
                                <p className="mt-1 text-xs font-semibold leading-snug text-navy-900">{item.title}</p>
                                <p className="mt-1 break-words text-[10px] leading-4 text-ink-soft">{item.detail}</p>
                                {item.meta && <p className="mt-1 break-words text-[10px] leading-4 text-ink-faint">{item.meta}</p>}
                                {showStatus && (
                                  <p className="mt-1.5 inline-block border border-line bg-sand px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-ink-soft">
                                    {statusLabel(item.status)}
                                  </p>
                                )}
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="px-3 py-6 text-center text-[11px] text-ink-faint">Nothing scheduled</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {legal.totalMatters !== null && (
            <section className="grid min-w-0 gap-5 xl:grid-cols-12">
              <div className={showDirectoryCard ? "min-w-0 overflow-hidden rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-6 xl:col-span-7" : "min-w-0 overflow-hidden rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-6 xl:col-span-12"}>
                <SectionHeading eyebrow="Engagement overview" title="Matter portfolio" href="/admin/legal-operations/matters" linkLabel="All matters" />
                <div className="grid grid-cols-1 divide-y divide-line border-y border-line py-4 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                  <div className="pb-4 sm:pb-0 sm:pr-4"><p className="font-serif text-2xl text-navy-900">{legal.totalMatters}</p><p className="mt-1 text-[10px] text-ink-faint">Matters within your scope</p></div>
                  <div className="pt-4 sm:pl-4 sm:pt-0"><p className="font-serif text-2xl text-navy-900">{legal.onHoldMatters ?? 0}</p><p className="mt-1 text-[10px] text-ink-faint">On hold</p></div>
                </div>
                <p className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Recently updated matters</p>
                {legal.recentMatters.length > 0 ? (
                  <ul className="max-h-80 divide-y divide-line/80 overflow-y-auto pr-1">
                    {legal.recentMatters.map((matter) => (
                      <li key={matter.id} className="py-1.5">
                        <Link href={"/admin/legal-operations/matters/" + matter.id} className="block rounded-lg px-2 py-2.5 transition-colors hover:bg-sand/60">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-navy-900">{matter.number}</span>
                              <span className="mt-1 block break-words text-[11px] text-ink-soft sm:truncate">{matter.title}</span>
                              <span className="mt-1 block break-words text-[10px] text-ink-faint sm:truncate">{matter.client?.name ?? "Client not linked"}</span>
                            </span>
                            <span className="w-fit max-w-full shrink-0 border border-line px-2 py-1 text-[9px] uppercase tracking-wider text-ink-soft">{statusLabel(matter.status)}</span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl bg-sand/45 px-4 py-7 text-center text-xs text-ink-faint">No matters are available within your current access scope.</p>
                )}
              </div>

              {showDirectoryCard && (
                <div className="min-w-0 overflow-hidden rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-6 xl:col-span-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Firm records</p>
                  <h2 className="mb-4 mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Directory &amp; audit trail</h2>
                  <div className="divide-y divide-line/80 border-y border-line/80">
                    {legal.clientCount !== null && (
                      <Link href="/admin/legal-operations/clients" className="group flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div>
                          <p className="break-words text-xs font-semibold text-navy-900 group-hover:text-gold-700">Client records</p>
                          <p className="mt-1 break-words text-[11px] text-ink-faint">Client and contact directory</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-serif text-2xl text-navy-900">{legal.clientCount}</span>
                          <span className="text-sm text-gold-700" aria-hidden="true">â†’</span>
                        </div>
                      </Link>
                    )}
                    {legal.staffCount !== null && (
                      <Link href="/admin/legal-operations/staff" className="group flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div>
                          <p className="break-words text-xs font-semibold text-navy-900 group-hover:text-gold-700">Active personnel</p>
                          <p className="mt-1 break-words text-[11px] text-ink-faint">Legal staff directory</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-serif text-2xl text-navy-900">{legal.staffCount}</span>
                          <span className="text-sm text-gold-700" aria-hidden="true">â†’</span>
                        </div>
                      </Link>
                    )}
                    {canSeeAudit && (
                      <Link href="/admin/audit" className="group flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div>
                          <p className="break-words text-xs font-semibold text-navy-900 group-hover:text-gold-700">Audit Log</p>
                          <p className="mt-1 break-words text-[11px] text-ink-faint">Full record of actions taken on the platform, available on the sidebar</p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-gold-700 group-hover:text-navy-900">Open â†’</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {legal.totalMatters === null && legal.todayTaskCount === null && !legal.canDiary && (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-6">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Authorised workspace</p>
                <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Court &amp; judicial directory</h2>
                <p className="mt-1 max-w-xl text-xs leading-5 text-ink-soft">Your current role is authorised to consult the firm&apos;s court and judicial officer records. Other legal modules remain restricted by your assigned permissions.</p>
              </div>
              <Link href="/admin/legal-operations/courts" className="rounded-lg border border-navy-900 bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-navy-800">Open court directory â†’</Link>
            </section>
          )}
        </>
      )}

      {cmsStats && (
        <section className="rounded-2xl border border-line/80 bg-white p-5 shadow-[0_8px_28px_rgba(6,18,50,0.035)] sm:p-7">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">Digital presence</p>
              <h2 className="mt-1 font-serif text-xl text-navy-900 sm:text-2xl">Website &amp; content administration</h2>
              <p className="mt-1 text-xs text-ink-faint">The public-facing work of the firm, alongside legal operations.</p>
            </div>
            {hasPermission(role, "ENQUIRY_VIEW") && <Link href="/admin/analytics" className="text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4">View analytics â†’</Link>}
          </div>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line/80 bg-sand/30 px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Open enquiries</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.openEnquiries}</p></div>
            <div className="rounded-xl border border-line/80 bg-sand/30 px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Unassigned enquiries</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.unassignedEnquiries}</p></div>
            <div className="rounded-xl border border-line/80 bg-sand/30 px-4 py-3"><p className="text-[9px] font-semibold uppercase tracking-wider text-ink-faint">Follow-ups due</p><p className="mt-1 font-serif text-2xl text-navy-900">{cmsStats.followUpDue}</p></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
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
              <div key={String(label)} className="rounded-xl border border-line/80 bg-white px-3 py-3">
                <p className="text-[9px] font-semibold uppercase leading-snug tracking-wider text-ink-faint">{label}</p>
                <p className="mt-2 font-serif text-2xl text-navy-900">{Number(value).toLocaleString("en-NG")}</p>
              </div>
            ))}
          </div>
          {cmsActions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {cmsActions.map((action) => <Link key={action.href} href={action.href} className="border border-line bg-white px-3 py-2 text-xs font-medium text-navy-900 transition-colors hover:border-gold-500">{action.label} â†’</Link>)}
            </div>
          )}
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[10px] text-ink-faint">
        <span>Sure Path Attorneys Â· Internal workspace</span>
        <span>All dates and times are displayed in Africa/Lagos.</span>
        {unreadCount > 0 && <Link href="/admin/notifications" className="font-semibold text-gold-700">{unreadCount} unread notification{unreadCount === 1 ? "" : "s"} â†’</Link>}
      </footer>
      <PersonalTodoPopup initialTodos={personalTodos} />
    </div>
  );
}











