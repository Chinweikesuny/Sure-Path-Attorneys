import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function LegalCourtsPage() {
  await requirePermission("COURT_VIEW");
  const courts = await db.court.findMany({ orderBy: [{ state: "asc" }, { city: "asc" }, { name: "asc" }], take: 100, include: { _count: { select: { judges: true, matters: true } } } });
  return <div className="mx-auto w-full max-w-6xl space-y-6"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p><h1 className="mt-2 font-serif text-3xl text-navy-900">Courts & Judges</h1><p className="mt-2 text-sm text-ink-soft">A reusable directory of courts, divisions and judicial officers.</p></div><Link href="/admin/legal-operations/courts/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Add court / judge</Link></header>
  <div className="overflow-hidden rounded-xl border border-line bg-paper"><div className="border-b border-line px-5 py-4 text-sm text-ink-soft">{courts.length} court record{courts.length === 1 ? "" : "s"} (maximum 100)</div>{courts.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-sand text-xs text-ink-faint"><tr><th className="px-5 py-3">Court</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Judges</th><th className="px-5 py-3">Matters</th></tr></thead><tbody className="divide-y divide-line">{courts.map(c => <tr key={c.id}><td className="px-5 py-4 font-medium text-navy-900">{c.name}<span className="block text-xs font-normal text-ink-faint">{[c.level,c.division].filter(Boolean).join(" · ")}</span></td><td className="px-5 py-4">{[c.city,c.state,c.country].filter(Boolean).join(", ")}</td><td className="px-5 py-4">{c._count.judges}</td><td className="px-5 py-4">{c._count.matters}</td></tr>)}</tbody></table></div> : <p className="px-5 py-10 text-sm text-ink-faint">No court records have been added yet.</p>}</div></div>;
}
