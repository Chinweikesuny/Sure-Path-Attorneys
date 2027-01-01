import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DiaryEventStatus, DiaryEventType, MatterMemberRole } from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  matterScopeWhere,
  requireLegalPermission,
} from "@/lib/auth/legal-access";
import {
  canDeleteDiaryEventRecord,
  canEditDiaryEventRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { toLagosDateTimeLocalInput } from "@/lib/legal-operations/matter-diary";
import { ensureNigerianCourtDirectory } from "@/lib/legal-operations/nigerian-courts";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { SearchableSelect } from "@/components/admin/searchable-select";
import { deleteDiaryEvent, updateDiaryEvent } from "../../../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type Context = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string | string[] } | undefined>;
};

export default async function EditDiaryEventPage({ params, searchParams }: Context) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const { id } = await params;
  const query = await searchParams;

  const event = await db.calendar_events.findUnique({
    where: { id },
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
      assignedStaff: { select: { id: true, firstName: true, lastName: true } },
    },
  });
  if (!event) notFound();

  const hasDiaryAccessToMatter = event.matterId
    ? await canAccessMatterInScope(current, "DIARY_MANAGE", event.matterId, MatterMemberRole.WRITE)
    : false;
  const actor = toLegalActor(current);
  const eventRef = {
    id: event.id,
    adminUserId: event.adminUserId,
    matterId: event.matterId,
    matter: event.matter,
  };
  if (!canEditDiaryEventRecord(actor, eventRef, { hasDiaryAccessToMatter })) {
    redirect("/admin/unauthorized");
  }
  const canDelete = canDeleteDiaryEventRecord(actor, eventRef, { hasDiaryAccessToMatter });

  await ensureNigerianCourtDirectory();
  const [matters, courts, judges, staff] = await Promise.all([
    db.matter.findMany({
      where: { AND: [{ status: { not: "ARCHIVED" } }, matterScopeWhere(current)] },
      orderBy: { number: "asc" },
      select: { id: true, number: true, title: true },
    }),
    db.court.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, location: true },
    }),
    db.judge.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.legalStaff.findMany({
      where: { status: "ACTIVE", adminUser: { is: { status: "ACTIVE" } } },
      orderBy: { lastName: "asc" },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);

  const matterOptions = [...matters];
  if (event.matter && !matterOptions.some((m) => m.id === event.matter!.id)) {
    matterOptions.unshift({
      id: event.matter.id,
      number: event.matter.number,
      title: event.matter.title,
    });
  }
  const staffOptions = [...staff];
  if (event.assignedStaff && !staffOptions.some((s) => s.id === event.assignedStaff!.id)) {
    staffOptions.unshift({
      id: event.assignedStaff.id,
      firstName: event.assignedStaff.firstName,
      lastName: event.assignedStaff.lastName,
    });
  }

  const rawReturnTo = Array.isArray(query?.returnTo) ? query.returnTo[0] : query?.returnTo;
  const returnTo =
    rawReturnTo && rawReturnTo.startsWith("/admin/") && !rawReturnTo.startsWith("//")
      ? rawReturnTo
      : "/admin/legal-operations/diary";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Link href={returnTo} className="text-sm text-ink-soft">
          ← Back to Court diary
        </Link>
        <h1 className="mt-3 font-serif text-3xl text-navy-900">Edit diary event</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Update the hearing, mention, deadline or appointment. Changes reflect on the Court diary and
          dashboard Week activity.
        </p>
      </div>

      <form action={updateDiaryEvent} className="space-y-5 rounded-xl border border-line bg-paper p-6">
        <input type="hidden" name="eventId" value={event.id} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-ink-soft sm:col-span-2">
            Event title *
            <input
              name="title"
              required
              defaultValue={event.title}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Event type *
            <select
              name="eventType"
              required
              defaultValue={event.eventType}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              {Object.values(DiaryEventType).map((t) => (
                <option key={t} value={t}>{t.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft">
            Status
            <select
              name="status"
              defaultValue={event.status}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              {Object.values(DiaryEventStatus).map((s) => (
                <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Matter
            <select
              name="matterId"
              defaultValue={event.matterId ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="">General / not linked</option>
              {matterOptions.map((m) => (
                <option key={m.id} value={m.id}>{m.number} · {m.title}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft">
            Start date and time *
            <input
              name="startsAt"
              type="datetime-local"
              required
              defaultValue={toLagosDateTimeLocalInput(event.startAt)}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            End date and time
            <input
              name="endsAt"
              type="datetime-local"
              defaultValue={event.endAt ? toLagosDateTimeLocalInput(event.endAt) : ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Reminder target
            <input
              name="reminderAt"
              type="datetime-local"
              defaultValue={event.reminderAt ? toLagosDateTimeLocalInput(event.reminderAt) : ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Responsible staff
            <select
              name="assignedStaffId"
              defaultValue={event.assignedStaffId ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="">Unassigned</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] text-ink-faint">
              For matter-linked events, the responsible staff member must be on the matter team.
            </span>
          </label>
          <SearchableSelect
            name="courtId"
            label="Court"
            defaultValue={event.courtId ?? ""}
            emptyOptionLabel="Not applicable"
            options={courts.map((court) => ({
              value: court.id,
              label: [court.name, court.location].filter(Boolean).join(" · "),
            }))}
          />
          <SearchableSelect
            name="judgeId"
            label="Judge"
            defaultValue={event.judgeId ?? ""}
            emptyOptionLabel="Not assigned"
            options={judges.map((judge) => ({ value: judge.id, label: judge.name }))}
          />
          <label className="text-sm text-ink-soft">
            Courtroom
            <input
              name="courtroom"
              defaultValue={event.courtroom ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Location
            <input
              name="location"
              defaultValue={event.location ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink-soft">
            <input type="checkbox" name="allDay" defaultChecked={event.allDay} /> All-day event
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Description / preparation notes
            <textarea
              name="description"
              rows={4}
              defaultValue={event.description ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
        </div>
        <div className="flex justify-end gap-3">
          <Link href={returnTo} className="rounded-lg border border-line px-4 py-2 text-sm">
            Cancel
          </Link>
          <button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">
            Save diary event
          </button>
        </div>
      </form>

      {canDelete && (
        <section className="rounded-xl border border-red-200 bg-paper p-6">
          <h2 className="font-serif text-lg text-navy-900">Delete diary event</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Permanently remove this entry from the Court diary and dashboard Week activity.
          </p>
          <form action={deleteDiaryEvent} className="mt-4 flex justify-end">
            <input type="hidden" name="eventId" value={event.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <ConfirmSubmitButton
              message={`Permanently delete diary event "${event.title}"? This removes it from the Court diary and dashboard Week activity.`}
              className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
            >
              Delete diary event
            </ConfirmSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
