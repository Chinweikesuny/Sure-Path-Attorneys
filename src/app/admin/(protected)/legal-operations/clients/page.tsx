import Link from "next/link";
import { db } from "@/lib/db";
import { requireLegalPermission } from "@/lib/auth/legal-access";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function LegalClientsPage() {
  await requireLegalPermission("CLIENT_VIEW");
  const clients = await db.client.findMany({ orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, clientCode: true, name: true, organisation: true, email: true, phone: true, _count: { select: { matters: true } } } });
  return <div className="mx-auto w-full max-w-6xl space-y-6"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-gold-700">Legal Operations</p><h1 className="mt-2 font-serif text-3xl text-navy-900">Clients</h1><p className="mt-2 text-sm text-ink-soft">Confidential client directory and engagement references.</p></div><Link href="/admin/legal-operations/clients/new" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Add client</Link></header>
  <div className="overflow-hidden rounded-xl border border-line bg-paper"><div className="border-b border-line px-5 py-4 text-sm text-ink-soft">Showing {clients.length} client record{clients.length === 1 ? "" : "s"} (maximum 100)</div>{clients.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-sand text-xs text-ink-faint"><tr><th className="px-5 py-3">Client</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3">Phone</th><th className="px-5 py-3">Matters</th></tr></thead><tbody className="divide-y divide-line">{clients.map(c => <tr key={c.id}><td className="px-5 py-4 font-medium text-navy-900">{c.name}<span className="block text-xs font-normal text-ink-faint">{c.organisation ?? c.clientCode ?? "Client"}</span></td><td className="px-5 py-4">{c.email ?? "—"}</td><td className="px-5 py-4">{c.phone ?? "—"}</td><td className="px-5 py-4">{c._count.matters}</td></tr>)}</tbody></table></div> : <p className="px-5 py-10 text-sm text-ink-faint">No client records have been created yet.</p>}</div></div>;
}
