import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MatterMemberRole, MatterPriority, TaskStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  isFirmWideLegalRole,
  matterScopeWhere,
  requireLegalPermission,
} from "@/lib/auth/legal-access";
import {
  canDeleteTaskRecord,
  canEditTaskRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { toLagosDateTimeLocalInput } from "@/lib/legal-operations/matter-diary";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteMatterTask, updateMatterTask } from "../../../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type Context = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] } | undefined>;
};

export default async function EditMatterTaskPage({ params, searchParams }: Context) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const { id } = await params;
  const query = await searchParams;

  const task = await db.activities.findFirst({
    where: { id, kind: "TASK" },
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
        select: {
          id: true,
          name: true,
          legalStaffProfile: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!task) notFound();

  const hasWriteAccessToMatter = task.matterId
    ? await canAccessMatterInScope(current, "TASK_MANAGE", task.matterId, MatterMemberRole.WRITE)
    : false;
  const actor = toLegalActor(current);
  if (!canEditTaskRecord(actor, task, { hasWriteAccessToMatter })) {
    redirect("/admin/unauthorized");
  }
  const canDelete = canDeleteTaskRecord(actor, task, { hasWriteAccessToMatter });

  const [matters, staff] = await Promise.all([
    db.matter.findMany({
      where: { AND: [{ status: { not: "ARCHIVED" } }, matterScopeWhere(current)] },
      orderBy: { number: "asc" },
      select: { id: true, number: true, title: true },
    }),
    db.legalStaff.findMany({
      where: { status: "ACTIVE", adminUser: { is: { status: "ACTIVE" } } },
      orderBy: { lastName: "asc" },
      select: {
        firstName: true,
        lastName: true,
        adminUser: { select: { id: true } },
      },
    }),
  ]);

  const firmWide = isFirmWideLegalRole(current);
  const matterOptions = [...matters];
  if (task.matter && !matterOptions.some((m) => m.id === task.matter!.id)) {
    matterOptions.unshift({ id: task.matter.id, number: task.matter.number, title: task.matter.title });
  }

  const staffOptions = staff.filter((s) => s.adminUser);
  const currentAssigneeInList = staffOptions.some((s) => s.adminUser?.id === task.assigneeId);
  const assigneeFallbackLabel = task.assignee?.legalStaffProfile
    ? `${task.assignee.legalStaffProfile.firstName} ${task.assignee.legalStaffProfile.lastName}`
    : task.assignee?.name ?? "Current assignee";

  const rawReturnTo = Array.isArray(query?.returnTo) ? query.returnTo[0] : query?.returnTo;
  const returnTo =
    rawReturnTo && rawReturnTo.startsWith("/admin/") && !rawReturnTo.startsWith("//")
      ? rawReturnTo
      : "/admin/legal-operations/tasks";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Link href={returnTo} className="text-sm text-ink-soft">
          Back to tasks
        </Link>
        <h1 className="mt-3 font-serif text-3xl text-navy-900">Edit task</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Update the task details, assignment, matter link or status. Changes are recorded in the
          matter history and audit log.
        </p>
      </div>
      <form action={updateMatterTask} className="space-y-5 rounded-xl border border-line bg-paper p-6">
        <input type="hidden" name="taskId" value={task.id} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-ink-soft sm:col-span-2">
            Task title *
            <input
              name="title"
              required
              defaultValue={task.title}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Matter
            <select
              name="matterId"
              defaultValue={task.matterId ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="" disabled={!firmWide}>
                {firmWide ? "General firm task" : "General firm task (partners only)"}
              </option>
              {matterOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.number} · {m.title}
                </option>
              ))}
            </select>
            {!firmWide && (
              <span className="mt-1 block text-[11px] text-ink-faint">
                Select a matter you have write access to. Only partners can set general firm tasks.
              </span>
            )}
          </label>
          <label className="text-sm text-ink-soft">
            Assigned staff
            <select
              name="assignedAdminId"
              defaultValue={task.assigneeId ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="">Unassigned</option>
              {task.assigneeId && !currentAssigneeInList && (
                <option value={task.assigneeId}>{assigneeFallbackLabel}</option>
              )}
              {staffOptions.map((s) =>
                s.adminUser ? (
                  <option key={s.adminUser.id} value={s.adminUser.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ) : null,
              )}
            </select>
            <span className="mt-1 block text-[11px] text-ink-faint">
              For matter-linked tasks, new assignees must be on the matter team.
            </span>
          </label>
          <label className="text-sm text-ink-soft">
            Priority
            <select
              name="priority"
              defaultValue={task.priority}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              {Object.values(MatterPriority).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft">
            Status
            <select
              name="status"
              defaultValue={task.status}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              {Object.values(TaskStatus).map((s) => (
                <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Due date
            <input
              name="dueAt"
              type="datetime-local"
              defaultValue={task.dueAt ? toLagosDateTimeLocalInput(task.dueAt) : ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
            <span className="mt-1 block text-[11px] text-ink-faint">
              Leave blank to clear the due date.
            </span>
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Instructions / description
            <textarea
              name="description"
              rows={4}
              defaultValue={task.description ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
        </div>
        <div className="flex justify-end gap-3">
          <Link
            href={returnTo}
            className="rounded-lg border border-line px-4 py-2 text-sm"
          >
            Cancel
          </Link>
          <button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">
            Save changes
          </button>
        </div>
      </form>

      {canDelete && (
        <section className="rounded-xl border border-red-200 bg-paper p-6">
          <h2 className="font-serif text-lg text-navy-900">Delete task</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Permanently remove this task from Tasks & Assignments and its matter page.
          </p>
          <form action={deleteMatterTask} className="mt-4 flex justify-end">
            <input type="hidden" name="taskId" value={task.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <ConfirmSubmitButton
              message={`Permanently delete task "${task.title}"?`}
              className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
            >
              Delete task
            </ConfirmSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
