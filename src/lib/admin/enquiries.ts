import "server-only";
import { db } from "@/lib/db";
import { EnquiryStatus, type Prisma } from "@prisma/client";
import { elapsedDays } from "@/lib/admin/analytics-helpers";

/**
 * Admin enquiries query layer.
 *
 * Read paths for the Enquiries management surface. Mutations live in
 * `enquiries-actions.ts`. Internal notes are only ever fetched through this
 * admin-only query — never from any public reader.
 */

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

export type EnquiryAdmin = EnquiryListItem & {
  message: string;
  source: string | null;
  respondedAt: Date | null;
  closedAt: Date | null;
};

export type EnquiryNoteItem = {
  id: string;
  body: string;
  author: { id: string; name: string };
  createdAt: Date;
};

export type EnquiryDetail = EnquiryAdmin & {
  notes: EnquiryNoteItem[];
};

export type EnquirySort = "date-desc" | "date-asc" | "name-asc";

export type EnquiryListFilter = {
  q?: string;
  status?: EnquiryStatus;
  sort?: EnquirySort;
  page?: number;
};

const PAGE_SIZE = 50;

export const ENQUIRY_SORT_OPTIONS: { value: EnquirySort; label: string }[] = [
  { value: "date-desc", label: "Most recent" },
  { value: "date-asc", label: "Oldest first" },
  { value: "name-asc", label: "Name (A–Z)" },
];

function buildWhere(filter: EnquiryListFilter): Prisma.EnquiryWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.EnquiryWhereInput = {};
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
      { subject: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(sort: EnquirySort | undefined): Prisma.EnquiryOrderByWithRelationInput[] {
  switch (sort) {
    case "date-asc":
      return [{ createdAt: "asc" }];
    case "name-asc":
      return [{ name: "asc" }, { createdAt: "desc" }];
    case "date-desc":
    default:
      return [{ createdAt: "desc" }];
  }
}

const listSelect = {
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
  notes: { select: { id: true }, take: 1 },
} as const;

const detailSelect = {
  ...listSelect,
  message: true,
  source: true,
  respondedAt: true,
  closedAt: true,
} as const;

function toListItem(row: {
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
  notes: { id: string }[];
}): EnquiryListItem {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    subject: row.subject,
    status: row.status,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt,
    noteCount: row.notes.length,
    followUpAt: row.followUpAt,
    lastContactedAt: row.lastContactedAt,
    ageDays: Math.max(0, elapsedDays(row.createdAt)),
  };
}

/** Paginated, filterable enquiry listing for the admin table. */
export async function listEnquiries(filter: EnquiryListFilter): Promise<{
  items: EnquiryListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.enquiry.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.enquiry.count({ where }),
  ]);

  return { items: rows.map(toListItem), total, page, pageSize: PAGE_SIZE };
}

/** Full record for the admin detail view, including internal notes. */
export async function getEnquiryAdmin(id: string): Promise<EnquiryDetail | null> {
  const row = await db.enquiry.findUnique({
    where: { id },
    select: {
      ...detailSelect,
      notes: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          body: true,
          author: { select: { id: true, name: true } },
          createdAt: true,
        },
      },
    },
  });
  if (!row) return null;
  const { notes, ...rest } = row;
  return {
    ...toListItem({ ...rest, notes: [] }),
    message: rest.message,
    source: rest.source,
    respondedAt: rest.respondedAt,
    closedAt: rest.closedAt,
    notes: notes.map((note) => ({
      id: note.id,
      body: note.body,
      author: note.author,
      createdAt: note.createdAt,
    })),
  };
}

/** Audit trail for one enquiry, newest first, with actor names attached. */
export async function getEnquiryAuditLog(enquiryId: string): Promise<
  {
    id: string;
    action: string;
    actorName: string | null;
    createdAt: Date;
    metadata: Prisma.JsonValue;
    assigneeName: string | null;
  }[]
> {
  const rows = await db.auditLog.findMany({
    where: { entityType: "Enquiry", entityId: enquiryId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      action: true,
      createdAt: true,
      metadata: true,
      actor: { select: { name: true } },
    },
  });

  // Resolve admin names referenced by ENQUIRY_ASSIGNED metadata (from/to ids).
  const adminIds = new Set<string>();
  for (const row of rows) {
    if (row.action === "ENQUIRY_ASSIGNED" && row.metadata && typeof row.metadata === "object") {
      const meta = row.metadata as { from?: string | null; to?: string | null };
      if (meta.to) adminIds.add(meta.to);
      if (meta.from) adminIds.add(meta.from);
    }
  }
  const adminMap = new Map<string, string>();
  if (adminIds.size > 0) {
    const admins = await db.adminUser.findMany({
      where: { id: { in: [...adminIds] } },
      select: { id: true, name: true },
    });
    for (const admin of admins) adminMap.set(admin.id, admin.name);
  }

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    actorName: row.actor?.name ?? null,
    createdAt: row.createdAt,
    metadata: row.metadata,
    assigneeName:
      row.action === "ENQUIRY_ASSIGNED" && row.metadata && typeof row.metadata === "object"
        ? (() => {
            const to = (row.metadata as { to?: string | null }).to;
            return to ? (adminMap.get(to) ?? null) : null;
          })()
        : null,
  }));
}

/** Active administrators eligible for enquiry assignment (for the dropdown). */
export async function getAssignableAdmins(): Promise<{ id: string; name: string }[]> {
  const admins = await db.adminUser.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true },
  });
  return admins;
}

/** New / in-review enquiry count for the list page header summary. */
export async function countOpenEnquiries(): Promise<number> {
  return db.enquiry.count({
    where: { status: { in: ["NEW", "IN_REVIEW"] } },
  });
}