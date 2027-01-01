import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { MatterMemberRole } from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  requireLegalPermission,
  taskScopeWhere,
  hasLegalPermission,
} from "@/lib/auth/legal-access";
import {
  canDeleteTaskRecord,
  canEditTaskRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteMatterTask, updateMatterTaskStatus } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<{ q?: string | string[] } | undefined>;

export default async function LegalTasksPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("TASK_VIEW");
  const canManageTasks = hasLegalPermission(current, "TASK_MANAGE");
  const actor = toLegalActor(current);
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";

  const filters: Prisma.activitiesWhereInput[] = [taskScopeWhere(current), { kind: "TASK" }];
  if (q) {
    filters.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { matter: { is: { number: { contains: q, mode: "insensitive" } } } },
        { matter: { is: { title: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }

  const listReturnTo = "/admin/legal-operations/tasks" + (q ? "?q=" + encodeURIComponent(q) : "");
  const tasks = await db.activities.findMany({
    where: { AND: filters },
    orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      matter: {
        select: {
          id: true,
          number: true,
          title: true,
          createdById: true,
          leadAdminId: true,
        },
      },
      assignee: {
        select: { name: true, legalStaffProfile: { select: { firstName: true, lastName: true } } },
      },
    },
  });

  const distinctMatterIds = Array.from(
    new Set(tasks.map((t) => t.matterId).filter((id): id is string => Boolean(id))),
  );
  const matterAccessEntries = canManageTasks
    ? await Promise.all(
        distinctMatterIds.map(async (matterId) => ({
          matterId,
          inScope: await canAccessMatterInScope(
            current,
            "TASK_MANAGE",
            matterId,
            MatterMemberRole.WRITE,
          ),
        })),
      )
    : [];
  const writeAccessByMatter = new Map(matterAccessEntries.map((entry) => [entry.matterId, entry.inScope]));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Tasks & Assignments</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Track work allocated to legal personnel and monitor due dates.
          </p>
        </div>
        {canManageTasks && (
          <Link
            href="/admin/legal-operations/tasks/new"
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white"
          >
            Create task
          </Link>
        )}
      </header>

      <AdminFilterBar
        searchPlaceholder="Search task title, description or matter number…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          {tasks.length} task records (maximum 200)
        </div>
        {tasks.length ? (
          <div className="divide-y divide-line">
            {tasks.map((t) => {
              const hasWriteAccessToMatter = t.matterId
                ? (writeAccessByMatter.get(t.matterId) ?? false)
                : false;
              const canEditTask =
                canManageTasks && canEditTaskRecord(actor, t, { hasWriteAccessToMatter });
              const canDeleteTask =
                canManageTasks && canDeleteTaskRecord(actor, t, { hasWriteAccessToMatter });
              const canChangeStatus =
                canManageTasks &&
                (canEditTask || (!t.matterId && t.assigneeId === current.admin.id));
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-start justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-navy-900">{t.title}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {t.matter ? t.matter.number + " · " + t.matter.title : "General firm task"}
                    </p>
                    <p className="mt-1 text-xs text-ink-faint">
                      Assigned to:{" "}
                      {t.assignee?.legalStaffProfile
                        ? `${t.assignee.legalStaffProfile.firstName} ${t.assignee.legalStaffProfile.lastName}`
                        : t.assignee?.name ?? "Unassigned"}{" "}
                      · Priority: {t.priority}
                    </p>
                    <p className="mt-1 text-xs text-ink-faint">
                      Due:{" "}
                      {t.dueAt
                        ? t.dueAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos" })
                        : "No due date"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-ink-soft">{t.status.replaceAll("_", " ")}</span>
                    {canEditTask && (
                      <Link
                        href={
                          "/admin/legal-operations/tasks/" +
                          t.id +
                          "/edit?returnTo=" +
                          encodeURIComponent(listReturnTo)
                        }
                        className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-navy-900 hover:bg-sand"
                      >
                        Edit
                      </Link>
                    )}
                    {canChangeStatus && (
                      <form action={updateMatterTaskStatus} className="flex items-center gap-2">
                        <input type="hidden" name="taskId" value={t.id} />
                        <select
                          name="status"
                          defaultValue={t.status}
                          className="rounded-lg border border-line bg-white px-2 py-2 text-xs"
                        >
                          {["TODO", "IN_PROGRESS", "BLOCKED", "COMPLETED", "CANCELLED"].map((x) => (
                            <option key={x} value={x}>
                              {x.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                        <button className="rounded-lg border border-line px-3 py-2 text-xs">
                          Update
                        </button>
                      </form>
                    )}
                    {canDeleteTask && (
                      <form action={deleteMatterTask}>
                        <input type="hidden" name="taskId" value={t.id} />
                        <input type="hidden" name="returnTo" value={listReturnTo} />
                        <ConfirmSubmitButton
                          message={`Delete task "${t.title}"? This removes it from Tasks & Assignments and its matter page.`}
                        >
                          Delete
                        </ConfirmSubmitButton>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="px-5 py-10 text-sm text-ink-faint">
            {q ? `No tasks match “${q}” within your access.` : "No tasks have been created."}
          </p>
        )}
      </div>
    </div>
  );
}
