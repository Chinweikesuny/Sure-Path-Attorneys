"use client";

import { useState } from "react";
import { exportReportLeads } from "@/lib/admin/report-leads-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type ReportLeadsExportProps = {
  reportId: string;
  title: string;
};

/** Trigger a client-side download of the server-built CSV. */
function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([`\uFEFF${csv}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ReportLeadsExport({ reportId, title }: ReportLeadsExportProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport() {
    setBusy(true);
    setError(null);
    const result = await exportReportLeads(reportId);
    setBusy(false);
    if (result.ok) {
      downloadCsv(result.csv, result.filename);
    } else {
      setError(result.error ?? "The export could not be generated.");
    }
  }

  return (
    <span className="flex items-center gap-2">
      <AdminButton size="sm" variant="secondary" onClick={() => void handleExport()} disabled={busy} title={title}>
        {busy ? "Exporting…" : "Export CSV"}
      </AdminButton>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}