"use client";

import { Fragment, useState } from "react";
import { cn } from "@/lib/cn";
import type { AuditLogListItem } from "@/lib/admin/audit";
import { auditActionLabel, auditEntityLabel } from "@/lib/admin/format";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";

type AuditLogTableProps = {
  items: AuditLogListItem[];
};

const TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function formatTimestamp(value: Date | string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : TIMESTAMP_FORMATTER.format(date);
}

function truncateId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 12)}…` : id;
}

/**
 * Safe, escaped rendering of arbitrary audit metadata.
 * Values are always rendered as React text — never as HTML.
 */
function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return "null";
  switch (typeof value) {
    case "string":
      return value;
    case "number":
    case "boolean":
      return String(value);
    default: {
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return String(value);
      }
    }
  }
}

function MetadataView({ metadata }: { metadata: AuditLogListItem["metadata"] }) {
  if (metadata === null || metadata === undefined || metadata === "") {
    return <span className="text-ink-faint">—</span>;
  }
  if (typeof metadata !== "object" || Array.isArray(metadata)) {
    return (
      <span className="text-sm text-ink break-words">{stringifyValue(metadata)}</span>
    );
  }
  const entries = Object.entries(metadata as Record<string, unknown>);
  if (entries.length === 0) {
    return <span className="text-ink-faint">Empty object</span>;
  }
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[minmax(8rem,14rem)_1fr]">
      {entries.map(([key, value]) => (
        <Fragment key={key}>
          <dt className="text-xs text-ink-faint">{key}</dt>
          <dd className="text-sm text-ink break-words">{stringifyValue(value)}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function DetailRow({ entry, label }: { entry: AuditLogListItem; label: string }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: "Entity ID", value: entry.entityId ?? "—" },
    {
      label: "Actor role",
      value: entry.actor ? entry.actor.role : "—",
    },
    { label: "IP address", value: entry.ipAddress ?? "—" },
    { label: "User agent", value: entry.userAgent ?? "—" },
  ];

  return (
    <tr>
      <td colSpan={5} className="bg-sand/40 px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((row) => (
              <div key={row.label}>
                <dt className="text-xs text-ink-faint">{row.label}</dt>
                <dd
                  className={cn(
                    "mt-0.5 text-sm break-words text-ink",
                    row.label === "User agent" && "font-mono text-xs text-ink-soft",
                  )}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
          <div>
            <h4 className="text-xs text-ink-faint">Metadata</h4>
            <div className="mt-1">
              <MetadataView metadata={entry.metadata} />
            </div>
          </div>
          <p className="text-xs text-ink-faint">
            {label} · {entry.id}
          </p>
        </div>
      </td>
    </tr>
  );
}

export function AuditLogTable({ items }: AuditLogTableProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <AdminTable
      headers={["Time", "Actor", "Action", "Entity", ""]}
      caption="Audit log events"
    >
      {items.map((entry) => {
        const isExpanded = expanded.has(entry.id);
        const actionLabel = auditActionLabel(entry.action);
        const entityLabel = auditEntityLabel(entry.entityType);
        return (
          <Fragment key={entry.id}>
            <AdminTableRow>
              <AdminTableCell className="whitespace-nowrap">
                {formatTimestamp(entry.createdAt)}
              </AdminTableCell>
              <AdminTableCell strong>{entry.actor?.name ?? "System"}</AdminTableCell>
              <AdminTableCell>{actionLabel}</AdminTableCell>
              <AdminTableCell>
                {entityLabel}
                {entry.entityId && (
                  <span className="ml-2 font-mono text-xs text-ink-faint">
                    {truncateId(entry.entityId)}
                  </span>
                )}
              </AdminTableCell>
              <AdminTableCell className="text-right">
                <button
                  type="button"
                  onClick={() => toggle(entry.id)}
                  aria-expanded={isExpanded}
                  aria-label={
                    isExpanded
                      ? `Hide details for ${actionLabel}`
                      : `Show details for ${actionLabel}`
                  }
                  className="rounded p-1 text-ink-faint transition-colors hover:text-navy-800"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className={cn(
                      "transition-transform",
                      isExpanded && "rotate-180",
                    )}
                  >
                    <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </AdminTableCell>
            </AdminTableRow>
            {isExpanded && <DetailRow entry={entry} label={actionLabel} />}
          </Fragment>
        );
      })}
    </AdminTable>
  );
}