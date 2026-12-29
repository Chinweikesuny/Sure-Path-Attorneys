"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
const types = ["COURT_PROCESS","COURT_ORDER","EVIDENCE","CORRESPONDENCE","CLIENT_DOCUMENT","LEGAL_OPINION","AGREEMENT","PLEADING","BRIEF","OTHER"];
export function MatterDocumentUpload({ matterId }: { matterId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setSuccess("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/admin/legal-operations/documents",{method:"POST",body:form});
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Upload failed."); return; }
      setSuccess("Document uploaded successfully.");
      formRef.current?.reset();
      router.refresh();
    } catch { setError("The upload could not be completed. Please try again."); }
    finally { setBusy(false); }
  }
  return <form ref={formRef} onSubmit={submit} className="space-y-3 border-b border-line p-5">
    <input type="hidden" name="matterId" value={matterId}/>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm text-ink-soft">Document title<input name="title" maxLength={300} placeholder="Defaults to the file name" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
      <label className="text-sm text-ink-soft">Document category<select name="documentType" defaultValue="OTHER" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink">{types.map(t=><option key={t} value={t}>{t.replaceAll("_"," ")}</option>)}</select></label>
      <label className="text-sm text-ink-soft sm:col-span-2">Choose document (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT; maximum 15 MB)<input name="file" type="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.gz" className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"/></label>
      <label className="text-sm text-ink-soft sm:col-span-2">Description<textarea name="description" maxLength={2000} rows={2} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink"/></label>
    </div>
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {success&&<p role="status" className="text-sm text-green-700">{success}</p>}
    <div className="flex justify-end"><button disabled={busy} className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy?"Uploading…":"Upload securely"}</button></div>
  </form>;
}
