import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission, hasLegalPermission } from "@/lib/auth/legal-access";
import {
  canDeleteCourtOrJudgeRecord,
  canEditCourtOrJudgeRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { ConfirmSubmitButton } from "@/components/admin/legal-operations/confirm-submit-button";
import { SearchableSelect } from "@/components/admin/searchable-select";
import { ensureNigerianCourtDirectory } from "@/lib/legal-operations/nigerian-courts";
import {
  deleteCourt,
  deleteJudge,
  updateCourt,
  updateJudge,
} from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

type SearchParams = Promise<
  { q?: string | string[]; deleted?: string | string[] } | undefined
>;

const inputClass = "mt-1 w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink";

export default async function LegalCourtsPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requireLegalPermission("COURT_VIEW");
  await ensureNigerianCourtDirectory();
  const canManageCourts = hasLegalPermission(current, "COURT_MANAGE");
  const actor = toLegalActor(current);
  const canEditCourts = canManageCourts && canEditCourtOrJudgeRecord(actor);
  const canDeleteCourts = canManageCourts && canDeleteCourtOrJudgeRecord(actor);
  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q)?.trim() ?? "";
  const deleted = Array.isArray(params?.deleted) ? params.deleted[0] : params?.deleted;

  const [courts, allCourts] = await Promise.all([
    db.court.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { location: { contains: q, mode: "insensitive" } },
              { jurisdiction: { contains: q, mode: "insensitive" } },
              { level: { contains: q, mode: "insensitive" } },
              { judges: { some: { name: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : undefined,
      orderBy: [{ jurisdiction: "asc" }, { location: "asc" }, { name: "asc" }],
      take: 100,
      include: {
        judges: {
          select: { id: true, name: true, courtId: true, notes: true },
          orderBy: { name: "asc" },
        },
        _count: { select: { judges: true, matters: true } },
      },
    }),
    canEditCourts
      ? db.court.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, location: true },
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900">Courts & Judges</h1>
          <p className="mt-2 text-sm text-ink-soft">
            A reusable directory of courts, divisions and judicial officers.
          </p>
        </div>
        {canManageCourts && (
          <Link
            href="/admin/legal-operations/courts/new"
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white"
          >
            Add court / judge
          </Link>
        )}
      </header>

      {deleted === "1" && (
        <div className="rounded-xl border border-line bg-sand/50 px-5 py-3 text-sm text-navy-900">
          Record deleted. Linked matters, diary events and judges were kept and unlinked from the
          removed court or judge.
        </div>
      )}

      <AdminFilterBar
        searchPlaceholder="Search court name, location, jurisdiction or judge…"
        searchDefaultValue={q}
      />

      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="border-b border-line px-5 py-4 text-sm text-ink-soft">
          {courts.length} court record{courts.length === 1 ? "" : "s"} (maximum 100)
        </div>
        {courts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-sand text-xs text-ink-faint">
                <tr>
                  <th className="px-5 py-3">Court</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Judges</th>
                  <th className="px-5 py-3">Matters</th>
                  {canEditCourts && <th className="px-5 py-3">Manage</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {courts.map((c) => {
                  const judges = q
                    ? [...c.judges].sort((a, b) => {
                        const needle = q.toLowerCase();
                        return (
                          (b.name.toLowerCase().includes(needle) ? 1 : 0) -
                          (a.name.toLowerCase().includes(needle) ? 1 : 0)
                        );
                      })
                    : c.judges;
                  return (
                    <tr key={c.id}>
                      <td className="px-5 py-4 font-medium text-navy-900 align-top">
                        {c.name}
                        <span className="block text-xs font-normal text-ink-faint">
                          {c.level ?? "Court"}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-top">
                        {[c.location, c.jurisdiction].filter(Boolean).join(", ") || "—"}
                      </td>
                      <td className="px-5 py-4 align-top">
                        {c._count.judges}
                        {judges.length > 0 && (
                          <span className="block max-w-xs text-xs text-ink-faint">
                            {judges.map((j) => j.name).join(", ")}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top">{c._count.matters}</td>
                      {canEditCourts && (
                        <td className="px-5 py-4 align-top">
                          <details className="min-w-64">
                            <summary className="cursor-pointer text-xs font-medium text-navy-900 hover:underline">
                              Manage court & judges
                            </summary>
                            <div className="mt-3 space-y-4 rounded-lg border border-line bg-sand/20 p-3">
                              <form action={updateCourt} className="space-y-2">
                                <input type="hidden" name="courtId" value={c.id} />
                                <p className="text-xs font-semibold text-navy-900">Court details</p>
                                <label className="block text-xs text-ink-soft">
                                  Court name *
                                  <input name="name" required defaultValue={c.name} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Level / division
                                  <input name="level" defaultValue={c.level ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Location
                                  <input name="location" defaultValue={c.location ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Jurisdiction
                                  <input name="jurisdiction" defaultValue={c.jurisdiction ?? ""} className={inputClass} />
                                </label>
                                <label className="block text-xs text-ink-soft">
                                  Notes
                                  <textarea name="notes" rows={2} defaultValue={c.notes ?? ""} className={inputClass} />
                                </label>
                                <button className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white">
                                  Save court
                                </button>
                              </form>

                              {canDeleteCourts && (
                                <form action={deleteCourt} className="border-t border-line pt-3">
                                  <input type="hidden" name="courtId" value={c.id} />
                                  <ConfirmSubmitButton
                                    message={`Delete court "${c.name}"? The court record is deleted, but judges, matters and diary events are kept and unlinked from this court.`}
                                  >
                                    Delete court
                                  </ConfirmSubmitButton>
                                </form>
                              )}

                              {c.judges.length > 0 && (
                                <div className="space-y-2 border-t border-line pt-3">
                                  <p className="text-xs font-semibold text-navy-900">Judges at this court</p>
                                  {c.judges.map((judge) => (
                                    <details key={judge.id} className="rounded-lg border border-line bg-white p-2.5">
                                      <summary className="cursor-pointer text-xs font-medium text-navy-900">
                                        {judge.name}
                                      </summary>
                                      <form action={updateJudge} className="mt-3 space-y-2">
                                        <input type="hidden" name="judgeId" value={judge.id} />
                                        <label className="block text-xs text-ink-soft">
                                          Judge name *
                                          <input name="name" required defaultValue={judge.name} className={inputClass} />
                                        </label>
                                        <SearchableSelect
                                          compact
                                          name="courtId"
                                          label="Court"
                                          defaultValue={judge.courtId ?? ""}
                                          emptyOptionLabel="Not linked to a specific court"
                                          options={allCourts.map((court) => ({
                                            value: court.id,
                                            label: [court.name, court.location].filter(Boolean).join(" · "),
                                          }))}
                                        />
                                        <label className="block text-xs text-ink-soft">
                                          Notes
                                          <textarea name="notes" rows={2} defaultValue={judge.notes ?? ""} className={inputClass} />
                                        </label>
                                        <button className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-medium text-white">
                                          Save judge
                                        </button>
                                      </form>
                                      {canDeleteCourts && (
                                        <form action={deleteJudge} className="mt-2">
                                          <input type="hidden" name="judgeId" value={judge.id} />
                                          <ConfirmSubmitButton
                                            message={`Delete judge "${judge.name}"? The judge record is deleted, but matters and diary events are kept and unlinked from this judge.`}
                                          >
                                            Delete judge
                                          </ConfirmSubmitButton>
                                        </form>
                                      )}
                                    </details>
                                  ))}
                                </div>
                              )}
                            </div>
                          </details>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-10 text-sm text-ink-faint">
            {q
              ? `No courts or judges match “${q}”.`
              : "No court records have been added yet."}
          </p>
        )}
      </div>
    </div>
  );
}
