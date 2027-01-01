import Link from "next/link";
import { MatterType } from "@prisma/client";
import { db } from "@/lib/db";
import { requireLegalPermission } from "@/lib/auth/legal-access";
import { createLegalMatter } from "../../actions";
import { SearchableSelect } from "@/components/admin/searchable-select";
import {
  MATTER_TYPE_CODES,
  lagosYear,
} from "@/lib/legal-operations/matter-number";
import {
  FEDERAL_HIGH_COURT_JUDGES,
  FEDERAL_HIGH_COURT_NAME,
} from "@/lib/legal-operations/fhc-judges";
import { ensureNigerianCourtDirectory } from "@/lib/legal-operations/nigerian-courts";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

async function ensureFhcJudges() {
  const fhc = await db.court.findFirst({
    where: { name: { equals: FEDERAL_HIGH_COURT_NAME, mode: "insensitive" } },
    select: { id: true },
  });
  const courtId =
    fhc?.id ??
    (
      await db.court.create({
        data: {
          name: FEDERAL_HIGH_COURT_NAME,
          level: "Federal High Court",
          jurisdiction: "Federal",
        },
        select: { id: true },
      })
    ).id;
  const existing = await db.judge.findMany({
    where: { name: { in: [...FEDERAL_HIGH_COURT_JUDGES] } },
    select: { name: true },
  });
  const existingSet = new Set(existing.map((j) => j.name.toLowerCase()));
  const missing = FEDERAL_HIGH_COURT_JUDGES.filter(
    (name) => !existingSet.has(name.toLowerCase()),
  );
  if (missing.length > 0) {
    await db.judge.createMany({
      data: missing.map((name) => ({ name, courtId })),
      skipDuplicates: true,
    });
  }
  return courtId;
}

export default async function NewLegalMatterPage() {
  await requireLegalPermission("MATTER_MANAGE");
  await ensureNigerianCourtDirectory();
  await ensureFhcJudges();
  const [clients, courts, practiceAreas, judges] = await Promise.all([
    db.client.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.court.findMany({
      orderBy: [{ location: "asc" }, { name: "asc" }],
      select: { id: true, name: true, location: true },
    }),
    db.practiceArea.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.judge.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, court: { select: { name: true } } },
    }),
  ]);
  const year = lagosYear();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Link href="/admin/legal-operations/matters" className="text-sm text-ink-soft">
          Back to Matters
        </Link>
        <h1 className="mt-3 font-serif text-3xl text-navy-900">Register a matter</h1>
        <p className="mt-2 text-sm text-ink-soft">
          Create the firm&apos;s master matter record. The internal reference is generated
          automatically from the matter type; diary events, tasks and documents attach to this record.
        </p>
      </div>
      <form action={createLegalMatter} className="space-y-5 rounded-xl border border-line bg-paper p-6">
        <div className="rounded-lg border border-gold-700/20 bg-sand/50 px-4 py-3 text-xs text-ink-soft">
          <p className="font-medium text-navy-900">Internal matter number is assigned automatically</p>
          <p className="mt-1">
            Each matter type has its own code, so the file number reads{" "}
            <span className="font-mono font-medium text-navy-900">SPA/&lt;TYPE&gt;/{year}/001</span> and
            increases sequentially within that type and year. It cannot be entered manually.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Object.values(MatterType).map((type) => (
              <span key={type} className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-navy-900">
                {MATTER_TYPE_CODES[type]}
              </span>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-ink-soft">
            Matter type *
            <select
              name="matterType"
              required
              defaultValue=""
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="" disabled>Select type</option>
              {Object.values(MatterType).map((type) => (
                <option key={type} value={type}>
                  {type.replaceAll("_", " ")} — SPA/{MATTER_TYPE_CODES[type]}/{year}/
                </option>
              ))}
            </select>
          </label>
          <SearchableSelect
            name="clientId"
            label="Client *"
            emptyOptionLabel="Select client"
            addNewOption={{
              fieldName: "newClientName",
              entityName: "client",
              label: "Add new client",
              placeholder: "Enter client name",
              helperText: "Saved as an individual client and linked to this matter when you save.",
            }}
            options={clients.map((client) => ({ value: client.id, label: client.name }))}
          />
          <label className="text-sm text-ink-soft sm:col-span-2">
            Matter title *
            <input
              name="title"
              required
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <SearchableSelect
            name="courtId"
            label="Court"
            emptyOptionLabel="Not applicable / not assigned"
            addNewOption={{
              fieldName: "newCourtName",
              entityName: "court",
              label: "Add new court",
              placeholder: "Enter the court name",
              helperText: "Saved to the directory and linked to this matter when you save.",
            }}
            options={courts.map((court) => ({
              value: court.id,
              label: [court.name, court.location].filter(Boolean).join(" - "),
            }))}
          />
          <SearchableSelect
            name="judgeId"
            label="Presiding judge"
            emptyOptionLabel="Not assigned / select judge"
            addNewOption={{
              fieldName: "newJudgeName",
              entityName: "judge",
              label: "Add new judge",
              placeholder: "e.g. Hon. Justice Firstname Lastname",
              helperText: "Saved to the directory and linked to this matter when you save.",
            }}
            options={judges.map((judge) => ({
              value: judge.id,
              label: judge.name + (judge.court?.name ? " (" + judge.court.name + ")" : ""),
            }))}
          />
          <label className="text-sm text-ink-soft">
            Practice area
            <select
              name="practiceAreaId"
              defaultValue=""
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            >
              <option value="">Not specified</option>
              {practiceAreas.map((area) => (
                <option key={area.id} value={area.id}>{area.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm text-ink-soft">
            Suit / proceeding number
            <input
              name="suitNumber"
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Filing date
            <input
              name="filingDate"
              type="date"
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft">
            Limitation / critical date
            <input
              name="limitationDate"
              type="date"
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Opposing counsel
            <textarea
              name="opposingCounsel"
              rows={2}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
          <label className="text-sm text-ink-soft sm:col-span-2">
            Matter description
            <textarea
              name="description"
              rows={4}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"
            />
          </label>
        </div>
        <div className="flex justify-end gap-3">
          <Link
            href="/admin/legal-operations/matters"
            className="rounded-lg border border-line px-4 py-2 text-sm"
          >
            Cancel
          </Link>
          <button className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white">
            Create matter
          </button>
        </div>
      </form>
    </div>
  );
}
