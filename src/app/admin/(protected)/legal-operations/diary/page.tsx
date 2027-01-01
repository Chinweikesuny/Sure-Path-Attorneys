import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { MatterMemberRole } from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  requireLegalPermission,
  diaryScopeWhere,
  hasLegalPermission,
} from "@/lib/auth/legal-access";
import {
  canDeleteDiaryEventRecord,
  canEditDiaryEventRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { deleteDiaryEvent } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<{ q?: string | string[] } | undefined>;

export default async function LegalDiaryPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("DIARY_VIEW");
  const canManageDiary = hasLegalPermission(current, "DIARY_MANAGE");
  const actor = toLegalActor(current);
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";
  const now = new Date();
  const listReturnTo = "/admin/legal-operations/diary" + (q ? "?q=" + encodeURIComponent(q) : "");

  const filters: Prisma.calendar_eventsWhereInput[] = [diaryScopeWhere(current)];
  if (!q) {
    filters.push({ startAt: { gte: new Date(now.getTime() - 7 * 86400000) } });
  }
  if (q) {
    filters.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { location: { contains: q, mode: "insensitive" } },
        { courtroom: { contains: q, mode: "insensitive" } },
        { court: { is: { name: { contains: q, mode: "insensitive" } } } },
        { matter: { is: { number: { contains: q, mode: "insensitive" } } } },
        { matter: { is: { title: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }

  const events = await db.calendar_events.findMany({
    where: { AND: filters },
    orderBy: { startAt: q ? "desc" : "asc" },
    take: 150,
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
      court: { select: { name: true, location: true } },
      assignedStaff: { select: { firstName: true, lastName: true } },
    },
  });

  const distinctMatterIds = Array.from(
    new Set(events.map((e) => e.matterId).filter((id): id is string => Boolean(id))),
  );
  const matterAccessEntries = canManageDiary
    ? await Promise.all(
        distinctMatterIds.map(async (matterId) => ({
          matterId,
          inScope: await canAccessMatterInScope(
            current,
            "DIARY_MANAGE",
            matterId,
            MatterMemberRole.WRITE,
          ),
        })),
      )
    : [];
  const diaryAccessByMatter = new Map(matterAccessEntries.map((entry) => [entry.matterId, entry.inScope]));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Court Diary</h1>
          <p className="mt-2 text-sm text-ink-soft">
            {q
              ? "Showing all matching diary entries, including past dates."
              : "Hearings, mentions, filing deadlines and other firm appointments. Showing the past seven days and upcoming events."}
          </p>
        </div>
        {canManageDiary && (
          <Link
            href="/admin/legal-operations/diary/new"
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white"
          >
            Schedule event
          </Link>
        )}
      </header>

      <AdminFilterBar
        searchPlaceholder="Search event title, location, court or matter number…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          {events.length} diary event{events.length === 1 ? "" : "s"}
        </div>
        {events.length ? (
          <div className="divide-y divide-line">
            {events.map((e) => {
              const hasDiaryAccessToMatter = e.matterId
                ? (diaryAccessByMatter.get(e.matterId) ?? false)
                : false;
              const canEditEvent =
                canManageDiary &&
                canEditDiaryEventRecord(actor, e, { hasDiaryAccessToMatter });
              const canDeleteEvent =
                canManageDiary &&
                canDeleteDiaryEventRecord(actor, e, { hasDiaryAccessToMatter });
              return (
                <div
                  key={e.id}
                  className="grid gap-2 px-5 py-4 sm:grid-cols-[180px_1fr_240px]"
                >
                  <div>
                    <p className="text-sm font-medium text-navy-900">
                      {e.startAt.toLocaleDateString("en-NG", {
                        timeZone: "Africa/Lagos",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    <p className="text-xs text-ink-faint">
                      {e.startAt.toLocaleTimeString("en-NG", {
                        timeZone: "Africa/Lagos",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {e.endAt
                        ? " – " +
                          e.endAt.toLocaleTimeString("en-NG", {
                            timeZone: "Africa/Lagos",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-navy-900">{e.title}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {e.eventType.replaceAll("_", " ")} ·{" "}
                      {e.matter ? (
                        <>
                          <Link
                            href={"/admin/legal-operations/matters/" + e.matter.id}
                            className="hover:underline"
                          >
                            {e.matter.number}
                          </Link>
                          {" · " + e.matter.title}
                        </>
                      ) : (
                        "General firm event"
                      )}
                    </p>
                    <p className="mt-1 text-xs text-ink-faint">
                      {[e.court?.name, e.court?.location, e.courtroom, e.location]
                        .filter(Boolean)
                        .join(" · ") || "Location not specified"}
                    </p>
                  </div>
                  <div className="space-y-2 text-xs text-ink-soft">
                    <p>
                      {e.assignedStaff
                        ? e.assignedStaff.firstName + " " + e.assignedStaff.lastName
                        : "No staff assigned"}
                    </p>
                    <p>{e.status.replaceAll("_", " ")}</p>
                    {(canEditEvent || canDeleteEvent) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {canEditEvent && (
                          <Link
                            href={
                              "/admin/legal-operations/diary/" +
                              e.id +
                              "/edit?returnTo=" +
                              encodeURIComponent(listReturnTo)
                            }
                            className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-navy-900 hover:bg-sand"
                          >
                            Edit
                          </Link>
                        )}
                        {canDeleteEvent && (
                          <form action={deleteDiaryEvent}>
                            <input type="hidden" name="eventId" value={e.id} />
                            <input type="hidden" name="returnTo" value={listReturnTo} />
                            <ConfirmSubmitButton
                              message={`Delete diary event "${e.title}" on ${e.startAt.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" })}? This removes it from the Court diary and dashboard Week activity.`}
                            >
                              Delete
                            </ConfirmSubmitButton>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="px-5 py-10 text-sm text-ink-faint">
            {q ? `No diary events match “${q}” within your access.` : "No diary events in this period."}
          </p>
        )}
      </div>
    </div>
  );
}
