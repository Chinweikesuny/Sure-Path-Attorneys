import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ClientType,
  DiaryEventType,
  MatterMemberRole,
  MatterStatus,
  MatterType,
  PartySide,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  hasLegalPermission,
  requireLegalPermission,
} from "@/lib/auth/legal-access";
import {
  canDeleteDiaryEventRecord,
  canDeleteDocumentRecord,
  canDeleteMatterRecord,
  canDeleteTaskRecord,
  canEditDiaryEventRecord,
  canEditMatterRecord,
  canEditTaskRecord,
  canSetMatterDiaryListing,
  hasFullLegalRecordAuthority,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import {
  addMatterNote,
  addMatterParty,
  assignMatterStaff,
  deleteDiaryEvent,
  deleteLegalMatter,
  deleteMatterDocument,
  deleteMatterTask,
  setMatterDiaryListing,
  updateMatterRecord,
} from "../../actions";
import { MatterDocumentUpload } from "@/components/admin/legal-operations/matter-document-upload";
import { DiaryAutoListCheckbox } from "@/components/admin/legal-operations/diary-auto-list-checkbox";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { SearchableSelect } from "@/components/admin/searchable-select";
import {
  defaultMatterDiaryEventType,
  defaultMatterDiaryStart,
  MATTER_DIARY_SYNC_TAG,
  toLagosDateTimeLocalInput,
} from "@/lib/legal-operations/matter-diary";
import { ensureNigerianCourtDirectory } from "@/lib/legal-operations/nigerian-courts";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type Context = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ diarySync?: string | string[] } | undefined>;
};

function date(value: Date | null | undefined) {
  return value
    ? value.toLocaleString("en-NG", {
        timeZone: "Africa/Lagos",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
}

function dateInput(value: Date | null) {
  return value
    ? new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(value)
    : "";
}

export default async function MatterDetailPage({ params, searchParams }: Context) {
  const { id } = await params;
  const query = await searchParams;
  const current = await requireLegalPermission("MATTER_VIEW", { matterId: id });
  await ensureNigerianCourtDirectory();
  const matter = await db.matter.findUnique({
    where: { id },
    include: {
      client: true,
      court: true,
      judge: true,
      leadAdmin: { select: { name: true } },
      practiceArea: true,
      parties: { include: { opposingParty: true }, orderBy: { createdAt: "asc" } },
      matter_members: {
        include: {
          adminUser: { select: { id: true, name: true, legalStaffProfile: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
      matter_counsel: { include: { lawyer: true }, orderBy: { createdAt: "asc" } },
      calendar_events: {
        orderBy: { startAt: "asc" },
        include: { court: true, judge: true, assignedStaff: true },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: { select: { name: true } },
          assignee: { select: { name: true, legalStaffProfile: { select: { firstName: true, lastName: true } } } },
        },
      },
      documents: {
        orderBy: { createdAt: "desc" },
        include: { media: { select: { id: true, originalFilename: true } } },
      },
    },
  });
  if (!matter) notFound();

  const actor = toLegalActor(current);
  const matterRef = { id: matter.id, createdById: matter.createdById, leadAdminId: matter.leadAdminId };
  const canEditMatter =
    hasLegalPermission(current, "MATTER_MANAGE") && canEditMatterRecord(actor, matterRef);
  const canDeleteMatter =
    hasLegalPermission(current, "MATTER_MANAGE") && canDeleteMatterRecord(actor, matterRef);
  const canUploadDocuments = hasLegalPermission(current, "DOCUMENT_MANAGE");
  const canNote = hasLegalPermission(current, "ACTIVITY_MANAGE");
  const hasDiaryWriteScope = hasLegalPermission(current, "DIARY_MANAGE")
    ? await canAccessMatterInScope(current, "DIARY_MANAGE", matter.id, MatterMemberRole.WRITE)
    : false;
  const canManageDiary =
    hasLegalPermission(current, "DIARY_MANAGE") &&
    canSetMatterDiaryListing(actor, matterRef, { inMatterDiaryScope: hasDiaryWriteScope });
  const hasTaskWriteAccessToMatter = hasLegalPermission(current, "TASK_MANAGE")
    ? await canAccessMatterInScope(current, "TASK_MANAGE", matter.id, MatterMemberRole.WRITE)
    : false;
  const hasDocumentAccessToMatter = canUploadDocuments
    ? await canAccessMatterInScope(current, "DOCUMENT_MANAGE", matter.id, MatterMemberRole.WRITE)
    : false;

  const [availableStaff, practiceAreas, courts, judges, assignableAccounts] = await Promise.all([
    canManageDiary
      ? db.legalStaff.findMany({
          where: { status: "ACTIVE", adminUser: { is: { status: "ACTIVE" } } },
          orderBy: { lastName: "asc" },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            adminUser: { select: { id: true } },
          },
        })
      : Promise.resolve([]),
    canEditMatter
      ? db.practiceArea.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
      : Promise.resolve([]),
    canEditMatter
      ? db.court.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, location: true },
        })
      : Promise.resolve([]),
    canEditMatter
      ? db.judge.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
      : Promise.resolve([]),
    canEditMatter
      ? db.adminUser.findMany({
          where: { status: "ACTIVE", role: { not: "EDITOR" } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
  ]);

  const tasks = matter.activities.filter((activity) => activity.kind === "TASK");
  const history = matter.activities.filter((activity) => activity.kind !== "TASK");
  const memberAdminIds = new Set(matter.matter_members.map((member) => member.adminUser.id));
  const assignableStaff = availableStaff.filter(
    (staff) => staff.adminUser && memberAdminIds.has(staff.adminUser.id),
  );
  const autoDiaryEvent =
    matter.calendar_events.find((event) => event.externalEventId === MATTER_DIARY_SYNC_TAG) ?? null;
  const isAutoListed = Boolean(autoDiaryEvent && autoDiaryEvent.status !== "CANCELLED");
  const diaryTypeOptions = Object.values(DiaryEventType);
  const defaultDiaryType = defaultMatterDiaryEventType(matter.matterType);
  const defaultDiaryStartInput = toLagosDateTimeLocalInput(
    autoDiaryEvent ? autoDiaryEvent.startAt : defaultMatterDiaryStart(matter.limitationDate),
  );
  const selectedDiaryStaffId = assignableStaff.some(
    (staff) => staff.id === autoDiaryEvent?.assignedStaffId,
  )
    ? autoDiaryEvent?.assignedStaffId ?? ""
    : "";
  const syncParam = Array.isArray(query?.diarySync) ? query?.diarySync[0] : query?.diarySync;
  const syncMessages: Record<string, string> = {
    added:
      "Matter added to Court diary. It appears on the Court diary now and in dashboard Week activity during the week of its date.",
    updated:
      "Court diary listing updated. Dashboard Week activity reflects the updated details during the week of the selected date.",
    removed:
      "Automatic Court diary entry removed. Manually scheduled diary events on this matter were not affected.",
  };
  const syncMessage = syncParam ? syncMessages[syncParam] ?? null : null;
  const matterReturnTo = "/admin/legal-operations/matters/" + matter.id;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7">
      <div>
        <Link href="/admin/legal-operations/matters" className="text-sm text-ink-soft">← Matters</Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-gold-700">{matter.number}</p>
            <h1 className="mt-2 font-serif text-3xl text-navy-900">{matter.title}</h1>
            <p className="mt-2 text-sm text-ink-soft">
              {matter.matterType.replaceAll("_", " ")} · {matter.status.replaceAll("_", " ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft">
              {matter.status.replaceAll("_", " ")}
            </span>
            {canEditMatter && (
              <Link
                href="#edit"
                className="rounded-full border border-navy-900 px-3 py-1 text-xs font-medium text-navy-900 hover:bg-sand"
              >
                Edit matter
              </Link>
            )}
          </div>
        </div>
      </div>

      {canEditMatter && (
        <section id="edit" className="scroll-mt-24 rounded-xl border border-line bg-paper">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-serif text-xl text-navy-900">Update matter record</h2>
          </div>
          <form action={updateMatterRecord} className="grid gap-4 p-5 sm:grid-cols-2">
            <input type="hidden" name="matterId" value={matter.id} />
            <div className="sm:col-span-2">
              <p className="text-sm text-ink-soft">Internal matter number</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sand/40 px-3 py-2">
                <span className="font-mono text-sm font-medium text-navy-900">{matter.number}</span>
                <span className="text-xs text-ink-faint">
                  Assigned automatically from the matter type at registration and never edited manually
                </span>
              </div>
            </div>
            <label className="text-sm text-ink-soft sm:col-span-2">
              Matter title *
              <input name="title" required defaultValue={matter.title} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" />
            </label>
            <label className="text-sm text-ink-soft">
              Matter status
              <select name="status" defaultValue={matter.status} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                {Object.values(MatterStatus).map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <label className="text-sm text-ink-soft">
              Matter type
              <select name="matterType" defaultValue={matter.matterType} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                {Object.values(MatterType).map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
              </select>
              <span className="mt-1 block text-[11px] text-ink-faint">
                Reference number {matter.number} stays unchanged when record details are edited.
              </span>
            </label>
            <label className="text-sm text-ink-soft">
              Suit / proceeding number
              <input name="suitNumber" defaultValue={matter.suitNumber ?? ""} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" />
            </label>
            <label className="text-sm text-ink-soft">
              Practice area
              <select name="practiceAreaId" defaultValue={matter.practiceAreaId ?? ""} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                <option value="">Not specified</option>
                {practiceAreas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
              </select>
            </label>
            <SearchableSelect
              name="courtId"
              label="Court"
              defaultValue={matter.courtId ?? ""}
              emptyOptionLabel="No court assigned"
              options={courts.map((court) => ({
                value: court.id,
                label: [court.name, court.location].filter(Boolean).join(" · "),
              }))}
            />
            <SearchableSelect
              name="judgeId"
              label="Judge"
              defaultValue={matter.judgeId ?? ""}
              emptyOptionLabel="Not assigned"
              options={judges.map((judge) => ({ value: judge.id, label: judge.name }))}
            />
            {hasFullLegalRecordAuthority(actor) && (
              <label className="text-sm text-ink-soft sm:col-span-2">
                Lead administrator / partner
                <select name="leadAdminId" defaultValue={matter.leadAdminId ?? ""} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                  {!assignableAccounts.some((account) => account.id === matter.leadAdminId) && matter.leadAdminId && (
                    <option value={matter.leadAdminId}>{matter.leadAdmin.name} (current)</option>
                  )}
                  {assignableAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name} · {account.email}</option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-ink-faint">
                  Only Managing Partners and Administrators can reassign the lead administrator.
                </span>
              </label>
            )}
            <label className="text-sm text-ink-soft">
              Filing date
              <input name="filingDate" type="date" defaultValue={dateInput(matter.filingDate)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" />
            </label>
            <label className="text-sm text-ink-soft">
              Limitation / critical date
              <input name="limitationDate" type="date" defaultValue={dateInput(matter.limitationDate)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" />
            </label>
            <label className="text-sm text-ink-soft sm:col-span-2">
              Opposing counsel
              <input name="opposingCounsel" defaultValue={matter.opposingCounsel ?? ""} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <button className="rounded-lg bg-navy-900 px-4 py-2 text-sm text-white">Save matter changes</button>
            </div>
          </form>
        </section>
      )}

      {canDeleteMatter && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-paper p-5">
          <div>
            <h2 className="font-serif text-lg text-navy-900">Delete matter</h2>
            <p className="mt-1 max-w-2xl text-xs text-ink-soft">
              Permanently removes this matter, its tasks, linked diary events, matter comments and
              document links. Media library files and audit logs are retained.
            </p>
          </div>
          <form action={deleteLegalMatter}>
            <input type="hidden" name="matterId" value={matter.id} />
            <ConfirmSubmitButton
              message={`Permanently delete matter ${matter.number} (${matter.title})? Its tasks, linked diary events, document links and matter comments will also be deleted. Uploaded media library files and audit logs are kept.`}
              className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
            >
              Delete this matter
            </ConfirmSubmitButton>
          </form>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Client</p>
          <p className="mt-2 text-sm font-medium text-navy-900">{matter.client.name}</p>
          <p className="mt-1 text-xs text-ink-soft">{matter.client.email ?? matter.client.phone ?? ""}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Court / suit number</p>
          <p className="mt-2 text-sm font-medium text-navy-900">{matter.court?.name ?? "No court assigned"}</p>
          <p className="mt-1 text-xs text-ink-soft">{[matter.court?.location, matter.suitNumber].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Practice area</p>
          <p className="mt-2 text-sm text-navy-900">{matter.practiceArea?.name ?? "Not specified"}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Matter team</p>
          <p className="mt-2 text-sm text-navy-900">
            {matter.matter_members.length
              ? matter.matter_members.map((member) => {
                  const staff = member.adminUser.legalStaffProfile;
                  return `${staff ? `${staff.firstName} ${staff.lastName}` : member.adminUser.name} (${member.role.toLowerCase()})`;
                }).join(", ")
              : "No additional team members"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Opened</p>
          <p className="mt-2 text-sm text-navy-900">{date(matter.openedAt)}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Lead administrator</p>
          <p className="mt-2 text-sm text-navy-900">{matter.leadAdmin.name}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Limitation date</p>
          <p className="mt-2 text-sm text-navy-900">{date(matter.limitationDate)}</p>
        </div>
        <div className="rounded-xl border border-line bg-paper p-5">
          <p className="text-xs text-ink-faint">Judge</p>
          <p className="mt-2 text-sm text-navy-900">{matter.judge?.name ?? "Not assigned"}</p>
        </div>
      </section>
      {matter.description && (
        <section className="rounded-xl border border-line bg-paper p-5">
          <h2 className="font-serif text-xl text-navy-900">Matter description</h2>
          <p className="mt-3 whitespace-pre-wrap text-sm text-ink-soft">{matter.description}</p>
        </section>
      )}

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Matter team</h2></div>
        {canEditMatter && (
          <form action={assignMatterStaff} className="grid gap-3 border-b border-line p-5 sm:grid-cols-[1fr_180px_auto]">
            <input type="hidden" name="matterId" value={matter.id} />
            <label className="text-sm text-ink-soft">
              Assign staff member
              <select name="adminUserId" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                <option value="" disabled>Select staff</option>
                {assignableAccounts.map((account) => (
                  <option key={account.id} value={account.id}>{account.name} · {account.email}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-soft">
              Matter access
              <select name="role" defaultValue={MatterMemberRole.READ} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                {Object.values(MatterMemberRole).map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <button className="self-end rounded-lg bg-navy-900 px-4 py-2 text-sm text-white">Assign</button>
          </form>
        )}
        {matter.matter_members.length ? (
          <div className="divide-y divide-line">
            {matter.matter_members.map((member) => {
              const staff = member.adminUser.legalStaffProfile;
              return (
                <div key={member.id} className="flex justify-between px-5 py-3 text-sm">
                  <span className="text-navy-900">{staff ? `${staff.firstName} ${staff.lastName}` : member.adminUser.name}</span>
                  <span className="text-xs text-ink-soft">{member.role}</span>
                </div>
              );
            })}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No additional personnel assigned.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Parties and counsel</h2></div>
        {canEditMatter && (
          <form action={addMatterParty} className="grid gap-3 border-b border-line p-5 sm:grid-cols-2">
            <input type="hidden" name="matterId" value={matter.id} />
            <label className="text-sm text-ink-soft">Party / organisation name *<input name="name" required className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <label className="text-sm text-ink-soft">Party type
              <select name="type" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                {Object.values(ClientType).map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <label className="text-sm text-ink-soft">Party side *
              <select name="side" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                <option value="" disabled>Select side</option>
                {Object.values(PartySide).map((side) => <option key={side} value={side}>{side.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <label className="text-sm text-ink-soft">Email<input name="email" type="email" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <label className="text-sm text-ink-soft">Phone<input name="phone" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <label className="text-sm text-ink-soft">Counsel name<input name="counselName" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <label className="text-sm text-ink-soft sm:col-span-2">Party notes<textarea name="notes" rows={2} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <div className="sm:col-span-2 flex justify-end"><button className="rounded-lg bg-navy-900 px-4 py-2 text-sm text-white">Add party</button></div>
          </form>
        )}
        {matter.parties.length ? (
          <div className="divide-y divide-line">
            {matter.parties.map((party) => (
              <div key={party.id} className="flex flex-wrap justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-navy-900">{party.opposingParty.name}</p>
                  <p className="text-xs text-ink-faint">{party.side.replaceAll("_", " ")}</p>
                </div>
                <p className="text-sm text-ink-soft">{party.opposingParty.email ?? party.opposingParty.phone ?? "Contact not recorded"}</p>
              </div>
            ))}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No additional parties recorded.</p>}
        {matter.matter_counsel.length > 0 && (
          <div className="border-t border-line px-5 py-4">
            <h3 className="text-sm font-medium text-navy-900">Counsel</h3>
            <ul className="mt-2 space-y-1 text-sm text-ink-soft">
              {matter.matter_counsel.map((item) => <li key={item.id}>{item.lawyer.name}{item.roleLabel ? ` · ${item.roleLabel}` : ""}</li>)}
            </ul>
          </div>
        )}
      </section>

      <section id="diary" className="scroll-mt-24 rounded-xl border border-line bg-paper">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="font-serif text-xl text-navy-900">Diary and procedural events</h2>
          <span
            className={
              isAutoListed
                ? "rounded-full bg-navy-900 px-3 py-1 text-xs text-white"
                : "rounded-full bg-sand px-3 py-1 text-xs text-ink-soft"
            }
          >
            {isAutoListed ? "On Court diary" : "Not auto-listed"}
          </span>
        </div>
        {syncMessage && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-sand/50 px-5 py-3 text-xs text-navy-900">
            <span>{syncMessage}</span>
            <span className="flex items-center gap-3">
              <Link href="/admin" className="font-medium underline">
                Open dashboard
              </Link>
              <Link href="/admin/legal-operations/diary" className="font-medium underline">
                Open Court diary
              </Link>
            </span>
          </div>
        )}
        {canManageDiary ? (
          <form action={setMatterDiaryListing} className="border-b border-line bg-sand/20 p-5">
            <input type="hidden" name="matterId" value={matter.id} />
            <label className="flex cursor-pointer items-start gap-3">
              <DiaryAutoListCheckbox
                defaultChecked={isAutoListed}
                label="Add this matter to Court diary automatically"
              />
              <span>
                <span className="block text-sm font-medium text-navy-900">
                  Add this matter to Court diary automatically
                </span>
                <span className="mt-0.5 block text-xs text-ink-soft">
                  Tick to add it to the Court diary and dashboard Week activity (during the week of
                  the date below); untick to remove the automatic entry. Court, judge and location
                  carry over from the matter.
                </span>
              </span>
            </label>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm text-ink-soft sm:col-span-2">
                Diary entry title
                <input
                  name="title"
                  defaultValue={autoDiaryEvent?.title ?? matter.title}
                  placeholder={matter.title}
                  className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
                />
              </label>
              <label className="text-sm text-ink-soft">
                Event type
                <select
                  name="eventType"
                  defaultValue={autoDiaryEvent?.eventType ?? defaultDiaryType}
                  className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
                >
                  {diaryTypeOptions.map((type) => (
                    <option key={type} value={type}>{type.replaceAll("_", " ")}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm text-ink-soft">
                Date and time
                <input
                  name="startsAt"
                  type="datetime-local"
                  defaultValue={defaultDiaryStartInput}
                  className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
                />
              </label>
              <label className="text-sm text-ink-soft sm:col-span-2">
                Responsible staff (matter team only)
                <select
                  name="assignedStaffId"
                  defaultValue={selectedDiaryStaffId}
                  className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
                >
                  <option value="">Matter team (no single person assigned)</option>
                  {assignableStaff.map((staff) => (
                    <option key={staff.id} value={staff.id}>
                      {staff.firstName} {staff.lastName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-xs text-ink-faint">
                {isAutoListed
                  ? "Currently on Court diary for " + date(autoDiaryEvent?.startAt) + ". Save details to update, or untick the checkmark to remove."
                  : "Defaults to the limitation date (if in the future) or next Monday at 9:00 AM. Week activity picks it up in the week containing its date."}
              </p>
              <button
                type="submit"
                className="rounded-lg border border-navy-900 bg-white px-4 py-2 text-xs font-medium text-navy-900 hover:bg-sand"
              >
                {isAutoListed ? "Save diary entry details" : "Save as Court diary entry"}
              </button>
            </div>
          </form>
        ) : (
          <div className="border-b border-line px-5 py-3 text-xs text-ink-soft">
            {isAutoListed
              ? "This matter is auto-listed on the Court diary and appears in dashboard Week activity during its scheduled week."
              : "This matter is not auto-listed on the Court diary. Users with permission to manage this matter's diary listing can add it."}
          </div>
        )}
        {matter.calendar_events.length ? (
          <div className="divide-y divide-line">
            {matter.calendar_events.map((event) => {
              const eventRef = {
                id: event.id,
                adminUserId: event.adminUserId,
                matterId: event.matterId,
                matter: matterRef,
              };
              const canEditEvent =
                hasLegalPermission(current, "DIARY_MANAGE") &&
                canEditDiaryEventRecord(actor, eventRef, { hasDiaryAccessToMatter: hasDiaryWriteScope });
              const canDeleteEvent =
                hasLegalPermission(current, "DIARY_MANAGE") &&
                canDeleteDiaryEventRecord(actor, eventRef, { hasDiaryAccessToMatter: hasDiaryWriteScope });
              return (
                <div key={event.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-navy-900">{event.title}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {event.externalEventId === MATTER_DIARY_SYNC_TAG && (
                        <span className="rounded bg-sand px-2 py-0.5 text-[11px] text-ink-soft">
                          Auto-listed from matter
                        </span>
                      )}
                      {canEditEvent && (
                        <Link
                          href={
                            "/admin/legal-operations/diary/" +
                            event.id +
                            "/edit?returnTo=" +
                            encodeURIComponent(matterReturnTo)
                          }
                          className="rounded-lg border border-line px-3 py-1 text-xs font-medium text-navy-900 hover:bg-sand"
                        >
                          Edit
                        </Link>
                      )}
                      {canDeleteEvent && (
                        <form action={deleteDiaryEvent}>
                          <input type="hidden" name="eventId" value={event.id} />
                          <input type="hidden" name="returnTo" value={matterReturnTo} />
                          <ConfirmSubmitButton
                            message={`Delete diary event "${event.title}"? This removes it from the Court diary and dashboard Week activity.`}
                          >
                            Delete
                          </ConfirmSubmitButton>
                        </form>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">{date(event.startAt)} · {event.eventType.replaceAll("_", " ")} · {event.status.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-xs text-ink-faint">{[event.court?.name, event.court?.location, event.judge?.name, event.assignedStaff ? `${event.assignedStaff.firstName} ${event.assignedStaff.lastName}` : null].filter(Boolean).join(" · ")}</p>
                </div>
              );
            })}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No diary events linked to this matter yet.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Tasks</h2></div>
        {tasks.length ? (
          <div className="divide-y divide-line">
            {tasks.map((task) => {
              const taskRef = {
                id: task.id,
                createdById: task.createdById,
                assigneeId: task.assigneeId,
                matterId: task.matterId,
                matter: matterRef,
              };
              const canEditTask =
                hasLegalPermission(current, "TASK_MANAGE") &&
                canEditTaskRecord(actor, taskRef, { hasWriteAccessToMatter: hasTaskWriteAccessToMatter });
              const canDeleteTask =
                hasLegalPermission(current, "TASK_MANAGE") &&
                canDeleteTaskRecord(actor, taskRef, { hasWriteAccessToMatter: hasTaskWriteAccessToMatter });
              return (
                <div key={task.id} className="flex flex-wrap justify-between gap-2 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium text-navy-900">{task.title}</p>
                    <p className="mt-1 text-xs text-ink-faint">
                      {task.assignee?.legalStaffProfile
                        ? `${task.assignee.legalStaffProfile.firstName} ${task.assignee.legalStaffProfile.lastName}`
                        : task.assignee?.name ?? "Unassigned"} · {task.priority} · Due {date(task.dueAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-ink-soft">{task.status.replaceAll("_", " ")}</span>
                    {canEditTask && (
                      <Link
                        href={
                          "/admin/legal-operations/tasks/" +
                          task.id +
                          "/edit?returnTo=" +
                          encodeURIComponent(matterReturnTo)
                        }
                        className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-navy-900 hover:bg-sand"
                      >
                        Edit
                      </Link>
                    )}
                    {canDeleteTask && (
                      <form action={deleteMatterTask}>
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="returnTo" value={matterReturnTo} />
                        <ConfirmSubmitButton
                          message={`Delete task "${task.title}"? This removes it from Tasks & Assignments and this matter.`}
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
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No tasks linked to this matter.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Matter documents</h2></div>
        {canUploadDocuments && <MatterDocumentUpload matterId={matter.id} />}
        {matter.documents.length ? (
          <div className="divide-y divide-line">
            {matter.documents.map((document) => {
              const canDeleteDocument =
                canUploadDocuments &&
                canDeleteDocumentRecord(
                  actor,
                  { uploadedById: document.uploadedById, matter: matterRef },
                  { hasDocumentAccessToMatter },
                );
              return (
                <div key={document.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div>
                    <Link href={"/api/admin/legal-operations/documents/" + document.id} className="text-sm font-medium text-navy-900 hover:underline">{document.title} · Download</Link>
                    <p className="mt-1 text-xs text-ink-faint">{document.kind.replaceAll("_", " ")} · {document.media.originalFilename ?? "File"} · {date(document.createdAt)}</p>
                  </div>
                  {canDeleteDocument && (
                    <form action={deleteMatterDocument}>
                      <input type="hidden" name="documentId" value={document.id} />
                      <input type="hidden" name="returnTo" value={matterReturnTo} />
                      <ConfirmSubmitButton
                        message={`Remove "${document.title}" from this matter? The document record and link are deleted, but the uploaded file remains in the Media library.`}
                      >
                        Remove
                      </ConfirmSubmitButton>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No documents have been uploaded to this matter yet.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Matter activity history</h2></div>
        {canNote && (
          <form action={addMatterNote} className="grid gap-3 border-b border-line p-5">
            <input type="hidden" name="matterId" value={matter.id} />
            <label className="text-sm text-ink-soft">Add an internal note<input name="summary" required placeholder="Brief activity summary" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <label className="text-sm text-ink-soft">Details<textarea name="details" rows={3} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink" /></label>
            <div className="flex justify-end"><button className="rounded-lg bg-navy-900 px-4 py-2 text-sm text-white">Add to history</button></div>
          </form>
        )}
        {history.length ? (
          <div className="divide-y divide-line">
            {history.map((activity) => (
              <div key={activity.id} className="px-5 py-4">
                <p className="text-sm font-medium text-navy-900">{activity.title}</p>
                <p className="mt-1 text-xs text-ink-faint">{date(activity.createdAt)} · {activity.createdBy.name} · {activity.kind.replaceAll("_", " ")}</p>
                {activity.description && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{activity.description}</p>}
              </div>
            ))}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No activity has been recorded yet.</p>}
      </section>
    </div>
  );
}
