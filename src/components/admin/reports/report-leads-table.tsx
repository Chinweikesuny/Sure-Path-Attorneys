import type { ReportLeadListItem } from "@/lib/admin/report-leads";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";

type ReportLeadsTableProps = {
  leads: ReportLeadListItem[];
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function ReportLeadsTable({ leads }: ReportLeadsTableProps) {
  return (
    <AdminTable
      headers={["Name", "Email", "Organisation", "Downloaded"]}
      caption="Report download leads"
    >
      {leads.map((lead) => (
        <AdminTableRow key={lead.id}>
          <AdminTableCell strong>{lead.name}</AdminTableCell>
          <AdminTableCell className="break-all">{lead.email}</AdminTableCell>
          <AdminTableCell className="break-all">{lead.organisation || "—"}</AdminTableCell>
          <AdminTableCell>
            <span className="text-xs text-ink-soft">{formatDate(lead.createdAt)}</span>
          </AdminTableCell>
        </AdminTableRow>
      ))}
    </AdminTable>
  );
}