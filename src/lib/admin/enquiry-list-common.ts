import type { EnquiryStatus, Prisma } from "@prisma/client";
import { elapsedDays } from "@/lib/admin/analytics-helpers";

/**
 * Enquiry list projection + mapper (Phase 21).
 *
 * Extracted from `enquiries.ts` (server-only) so the note-count logic is a
 * pure, testable unit. The Prisma row shape, the select and the mapping form a
 * single source of truth: the admin list, the detail page and the regression
 * suite all derive `noteCount` from `_count.notes` — never from a length-limited
 * `take: 1` subquery.
 */

export type EnquiryListRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  status: EnquiryStatus;
  assignedTo: { id: string; name: string } | null;
  createdAt: Date;
  followUpAt: Date | null;
  lastContactedAt: Date | null;
  _count: { notes: number };
};

export type EnquiryListItem = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  status: EnquiryStatus;
  assignedTo: { id: string; name: string } | null;
  createdAt: Date;
  noteCount: number;
  followUpAt: Date | null;
  lastContactedAt: Date | null;
  /** Whole days since submission (derived, never stored). */
  ageDays: number;
};

/** Prisma select for a single enquiry list row. Unchanged between list/detail. */
export const ENQUIRY_LIST_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  subject: true,
  status: true,
  assignedTo: { select: { id: true, name: true } },
  createdAt: true,
  followUpAt: true,
  lastContactedAt: true,
  _count: { select: { notes: true } },
} as const satisfies Prisma.EnquirySelect;

export function toEnquiryListItem(row: EnquiryListRow): EnquiryListItem {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    subject: row.subject,
    status: row.status,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt,
    noteCount: row._count.notes,
    followUpAt: row.followUpAt,
    lastContactedAt: row.lastContactedAt,
    ageDays: Math.max(0, elapsedDays(row.createdAt)),
  };
}