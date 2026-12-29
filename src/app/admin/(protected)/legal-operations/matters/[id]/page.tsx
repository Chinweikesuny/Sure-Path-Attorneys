import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ClientType,
  MatterMemberRole,
  MatterStatus,
  MatterType,
  PartySide,
} from "@prisma/client";
import { db } from "@/lib/db";
import { hasLegalPermission, requireLegalPermission } from "@/lib/auth/legal-access";
import {
  addMatterNote,
  addMatterParty,
  assignMatterStaff,
  updateMatterRecord,
} from "../../actions";
import { MatterDocumentUpload } from "@/components/admin/legal-operations/matter-document-upload";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type Context = { params: Promise<{ id: string }> };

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

export default async function MatterDetailPage({ params }: Context) {
  const { id } = await params;
  const current = await requireLegalPermission("MATTER_VIEW", { matterId: id });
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
          adminUser: { select: { name: true, legalStaffProfile: { select: { firstName: true, lastName: true } } } },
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

  const canManageMatter = hasLegalPermission(current, "MATTER_MANAGE");
  const canUploadDocuments = hasLegalPermission(current, "DOCUMENT_MANAGE");
  const canNote = hasLegalPermission(current, "ACTIVITY_MANAGE");
  const [availableStaff, practiceAreas] = canManageMatter
    ? await Promise.all([
        db.legalStaff.findMany({
          where: { status: "ACTIVE", adminUser: { is: { role: "LEGAL_USER", status: "ACTIVE" } } },
          orderBy: { lastName: "asc" },
          select: {
            firstName: true,
            lastName: true,
            adminUser: { select: { id: true } },
          },
        }),
        db.practiceArea.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
      ])
    : [[], []];
  const tasks = matter.activities.filter((activity) => activity.kind === "TASK");
  const history = matter.activities.filter((activity) => activity.kind !== "TASK");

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
          <span className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft">
            {matter.status.replaceAll("_", " ")}
          </span>
        </div>
      </div>

      {canManageMatter && (
        <section className="rounded-xl border border-line bg-paper">
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-serif text-xl text-navy-900">Update matter record</h2>
          </div>
          <form action={updateMatterRecord} className="grid gap-4 p-5 sm:grid-cols-2">
            <input type="hidden" name="matterId" value={matter.id} />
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
        {canManageMatter && (
          <form action={assignMatterStaff} className="grid gap-3 border-b border-line p-5 sm:grid-cols-[1fr_180px_auto]">
            <input type="hidden" name="matterId" value={matter.id} />
            <label className="text-sm text-ink-soft">
              Assign staff member
              <select name="adminUserId" required defaultValue="" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">
                <option value="" disabled>Select staff</option>
                {availableStaff.map((staff) => staff.adminUser && (
                  <option key={staff.adminUser.id} value={staff.adminUser.id}>{staff.firstName} {staff.lastName}</option>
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
        {canManageMatter && (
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

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Diary and procedural events</h2></div>
        {matter.calendar_events.length ? (
          <div className="divide-y divide-line">
            {matter.calendar_events.map((event) => (
              <div key={event.id} className="px-5 py-4">
                <p className="text-sm font-medium text-navy-900">{event.title}</p>
                <p className="mt-1 text-xs text-ink-soft">{date(event.startAt)} · {event.eventType.replaceAll("_", " ")} · {event.status.replaceAll("_", " ")}</p>
                <p className="mt-1 text-xs text-ink-faint">{[event.court?.name, event.court?.location, event.judge?.name, event.assignedStaff ? `${event.assignedStaff.firstName} ${event.assignedStaff.lastName}` : null].filter(Boolean).join(" · ")}</p>
              </div>
            ))}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No diary events linked to this matter yet.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Tasks</h2></div>
        {tasks.length ? (
          <div className="divide-y divide-line">
            {tasks.map((task) => (
              <div key={task.id} className="flex flex-wrap justify-between gap-2 px-5 py-4">
                <div>
                  <p className="text-sm font-medium text-navy-900">{task.title}</p>
                  <p className="mt-1 text-xs text-ink-faint">
                    {task.assignee?.legalStaffProfile
                      ? `${task.assignee.legalStaffProfile.firstName} ${task.assignee.legalStaffProfile.lastName}`
                      : task.assignee?.name ?? "Unassigned"} · {task.priority} · Due {date(task.dueAt)}
                  </p>
                </div>
                <span className="text-xs text-ink-soft">{task.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        ) : <p className="px-5 py-6 text-sm text-ink-faint">No tasks linked to this matter.</p>}
      </section>

      <section className="rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4"><h2 className="font-serif text-xl text-navy-900">Matter documents</h2></div>
        {canUploadDocuments && <MatterDocumentUpload matterId={matter.id} />}
        {matter.documents.length ? (
          <div className="divide-y divide-line">
            {matter.documents.map((document) => (
              <div key={document.id} className="px-5 py-4">
                <Link href={"/api/admin/legal-operations/documents/" + document.id} className="text-sm font-medium text-navy-900 hover:underline">{document.title} · Download</Link>
                <p className="mt-1 text-xs text-ink-faint">{document.kind.replaceAll("_", " ")} · {document.media.originalFilename ?? "File"} · {date(document.createdAt)}</p>
              </div>
            ))}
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
