"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";

/**
 * Report download-lead export (Phase 20).
 *
 * Admin-only CSV export of a report's download leads, scoped to a single
 * report id (mirroring the per-report viewer) and gated by REPORT_VIEW — the
 * same permission needed to view the leads page. Lead rows are personal data,
 * so every exported field is escaped against spreadsheet formula injection
 * exactly like the newsletter export, and the action is audited with a count
 * only (never the contents).
 */

export type ReportLeadsExportState =
  | { ok: true; csv: string; filename: string }
  | { ok: false; error: string };

/** Escape a CSV field and neutralise spreadsheet formula injection (= + - @). */
function escapeCsvValue(value: string): string {
  let safe = value;
  if (/^[=+\-@]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

function iso(value: Date | null | undefined): string {
  return value ? value.toISOString() : "";
}

function utcDateStamp(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * Build the CSV for one report's download leads (REPORT_VIEW). Never includes
 * ids, internal columns or object-storage references.
 */
export async function exportReportLeads(
  reportId: string,
): Promise<ReportLeadsExportState> {
  const current = await assertPermission("REPORT_VIEW");
  if (!current) return { ok: false, error: "You are not authorised to export report leads." };
  if (!reportId) return { ok: false, error: "Missing report id." };

  const report = await db.monthlyReport.findUnique({
    where: { id: reportId },
    select: { id: true, title: true },
  });
  if (!report) return { ok: false, error: "This report no longer exists." };

  const rows = await db.reportDownloadLead.findMany({
    where: { reportId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { name: true, email: true, organisation: true, createdAt: true },
  });

  const header = ["name", "email", "organisation", "downloadedAt"];
  const csvLines = [
    header.map(escapeCsvValue).join(","),
    ...rows.map((row) =>
      [row.name, row.email, row.organisation ?? "", iso(row.createdAt)]
        .map(escapeCsvValue)
        .join(","),
    ),
  ];

  const requestHeaders = await headers();
  const { ipAddress, userAgent } = describeRequest(requestHeaders);

  await logAudit({
    actorId: current.admin.id,
    action: "REPORT_LEADS_EXPORTED",
    entityType: "MonthlyReport",
    entityId: reportId,
    ipAddress,
    userAgent,
    metadata: { count: rows.length, reportTitle: report.title },
  });

  console.info("[report-leads] CSV export generated", {
    adminId: current.admin.id,
    reportId,
    count: rows.length,
  });

  return {
    ok: true,
    csv: csvLines.join("\n"),
    filename: `report-${reportId}-leads-${utcDateStamp()}.csv`,
  };
}