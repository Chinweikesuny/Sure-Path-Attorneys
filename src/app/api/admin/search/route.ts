import { NextResponse } from "next/server";
import { MatterMemberRole, type AdminRole, type LegalStaffRole, type Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth/session";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import {
  canAccessMatterInScope,
  getLegalAccess,
  hasLegalPermission,
  matterScopeWhere,
  taskScopeWhere,
  diaryScopeWhere,
} from "@/lib/auth/legal-access";
import {
  canEditDiaryEventRecord,
  canEditTaskRecord,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import { navGroupsForRole } from "@/lib/admin-nav";
import type { AdminSearchGroup, AdminSearchItem } from "@/lib/admin/search-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GROUP_LIMIT = 6;
const FETCH_LIMIT = 30;
const MAX_QUERY_LENGTH = 100;

function ci(value: string) {
  return { contains: value, mode: "insensitive" as const };
}

function statusLabel(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const dateFormatter = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  hour: "2-digit",
  minute: "2-digit",
});

function joinParts(parts: Array<string | null | undefined | false>, fallback = ""): string {
  const clean = parts.filter((part): part is string => Boolean(part && part.trim()));
  return clean.length ? clean.join(" · ") : fallback;
}

function rankRows<T>(rows: T[], query: string, textOf: (row: T) => string): T[] {
  const needle = query.trim().toLowerCase();
  return rows
    .map((row, index) => {
      const value = textOf(row).toLowerCase();
      const score = value === needle ? 0 : value.startsWith(needle) ? 1 : value.includes(needle) ? 2 : 3;
      return { row, index, score };
    })
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((entry) => entry.row);
}

function makeGroup(
  key: string,
  label: string,
  items: AdminSearchItem[],
  href?: string,
): AdminSearchGroup | null {
  if (!items.length) return null;
  return href ? { key, label, href, items } : { key, label, items };
}

function listHref(base: string, q: string): string {
  return `${base}?q=${encodeURIComponent(q)}`;
}

function pagesGroup(
  role: AdminRole,
  legalRole: LegalStaffRole | "SUPER_ADMIN" | null,
  query: string,
): AdminSearchGroup | null {
  const groups = navGroupsForRole(role, legalRole);
  const seen = new Set<string>();
  const needle = query.trim().toLowerCase();
  const items: AdminSearchItem[] = [];

  for (const group of groups) {
    for (const item of group.items) {
      if (seen.has(item.href)) continue;
      if (needle) {
        const haystack = `${item.label} ${item.description ?? ""} ${group.section}`.toLowerCase();
        if (!haystack.includes(needle)) continue;
      }
      seen.add(item.href);
      items.push({
        id: `page:${item.href}`,
        title: item.label,
        subtitle: `${group.section}${item.description ? ` · ${item.description}` : ""}`,
        href: item.href,
        badge: "Page",
      });
    }
  }

  const ranked = needle
    ? rankRows(items, query, (item) => item.title).slice(0, GROUP_LIMIT)
    : items.slice(0, GROUP_LIMIT);
  return makeGroup("pages", needle ? "Pages & sections" : "Quick navigation", ranked);
}

export async function GET(request: Request) {
  const current = await assertAdmin();
  if (!current) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH);

  try {
    const lctx = await getLegalAccess(current);
    const legalRole = lctx?.legalRole ?? null;
    const role = current.admin.role;
    const canCms = (permission: Permission) => hasPermission(role, permission);
    const canLegal = (permission: Permission) => Boolean(lctx && hasLegalPermission(lctx, permission));
    const encQuery = encodeURIComponent(query);

    if (query.length < 2) {
      const pages = pagesGroup(role, legalRole, query);
      return NextResponse.json({ query, groups: pages ? [pages] : [] });
    }

    const scopeQueries: Array<Promise<AdminSearchGroup | null>> = [];

    if (lctx && canLegal("MATTER_VIEW")) {
      const scope = matterScopeWhere(lctx);
      scopeQueries.push(
        (async () => {
          const rows = await db.matter.findMany({
            where: {
              AND: [
                scope,
                {
                  OR: [
                    { number: ci(query) },
                    { suitNumber: ci(query) },
                    { title: ci(query) },
                    { description: ci(query) },
                    { opposingCounsel: ci(query) },
                    { client: { is: { name: ci(query) } } },
                    { parties: { some: { opposingParty: { is: { name: ci(query) } } } } },
                  ],
                },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: FETCH_LIMIT,
            select: {
              id: true,
              number: true,
              suitNumber: true,
              title: true,
              status: true,
              client: { select: { name: true } },
            },
          });
          const items = rankRows(rows, query, (row) => `${row.number} ${row.title}`)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([
                row.number,
                row.suitNumber ? `Suit ${row.suitNumber}` : null,
                row.client.name,
              ]),
              href: `/admin/legal-operations/matters/${row.id}`,
              badge: statusLabel(row.status),
            }));
          return makeGroup("matters", "Cases & matters", items, `/admin/legal-operations/matters?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("TASK_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.activities.findMany({
            where: {
              AND: [
                taskScopeWhere(lctx),
                { kind: "TASK" },
                {
                  OR: [
                    { title: ci(query) },
                    { description: ci(query) },
                    { matter: { is: { number: ci(query) } } },
                    { matter: { is: { title: ci(query) } } },
                  ],
                },
              ],
            },
            orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
            take: FETCH_LIMIT,
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              dueAt: true,
              createdById: true,
              assigneeId: true,
              matterId: true,
              matter: { select: { number: true, createdById: true, leadAdminId: true } },
              assignee: { select: { name: true } },
            },
          });
          const ranked = rankRows(rows, query, (row) => row.title).slice(0, GROUP_LIMIT);
          const canEditRows = lctx && canLegal("TASK_MANAGE")
            ? await Promise.all(
                ranked.map(async (row) => {
                  const hasWriteAccessToMatter = row.matterId
                    ? await canAccessMatterInScope(
                        lctx,
                        "TASK_MANAGE",
                        row.matterId,
                        MatterMemberRole.WRITE,
                      )
                    : false;
                  return canEditTaskRecord(toLegalActor(lctx), row, { hasWriteAccessToMatter });
                }),
              )
            : ranked.map(() => false);
          const items = ranked.map((row, index) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([
                row.matter ? row.matter.number : "General firm task",
                row.assignee?.name ?? null,
                row.dueAt ? `Due ${dateFormatter.format(row.dueAt)}` : null,
                row.priority === "HIGH" || row.priority === "URGENT" ? statusLabel(row.priority) : null,
              ]),
              href: canEditRows[index]
                ? `/admin/legal-operations/tasks/${row.id}/edit`
                : listHref("/admin/legal-operations/tasks", row.title),
              badge: statusLabel(row.status),
            }));
          return makeGroup("tasks", "Tasks", items, `/admin/legal-operations/tasks?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("DIARY_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.calendar_events.findMany({
            where: {
              AND: [
                diaryScopeWhere(lctx),
                {
                  OR: [
                    { title: ci(query) },
                    { description: ci(query) },
                    { location: ci(query) },
                    { courtroom: ci(query) },
                    { court: { is: { name: ci(query) } } },
                    { matter: { is: { number: ci(query) } } },
                  ],
                },
              ],
            },
            orderBy: { startAt: "desc" },
            take: FETCH_LIMIT,
            select: {
              id: true,
              title: true,
              eventType: true,
              status: true,
              startAt: true,
              allDay: true,
              location: true,
              courtroom: true,
              adminUserId: true,
              matterId: true,
              matter: { select: { number: true, createdById: true, leadAdminId: true } },
              court: { select: { name: true } },
            },
          });
          const ranked = rankRows(rows, query, (row) => row.title).slice(0, GROUP_LIMIT);
          const canEditRows = lctx && canLegal("DIARY_MANAGE")
            ? await Promise.all(
                ranked.map(async (row) => {
                  const hasDiaryAccessToMatter = row.matterId
                    ? await canAccessMatterInScope(
                        lctx,
                        "DIARY_MANAGE",
                        row.matterId,
                        MatterMemberRole.WRITE,
                      )
                    : false;
                  return canEditDiaryEventRecord(toLegalActor(lctx), row, { hasDiaryAccessToMatter });
                }),
              )
            : ranked.map(() => false);
          const items = ranked.map((row, index) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([
                `${dateFormatter.format(row.startAt)}${row.allDay ? "" : ` · ${timeFormatter.format(row.startAt)}`}`,
                row.location ?? row.courtroom ?? row.court?.name ?? null,
                row.matter?.number ?? null,
                row.status === "CANCELLED" ? "Cancelled" : null,
              ]),
              href: canEditRows[index]
                ? `/admin/legal-operations/diary/${row.id}/edit`
                : listHref("/admin/legal-operations/diary", row.title),
              badge: statusLabel(row.eventType),
            }));
          return makeGroup("diary", "Court diary", items, `/admin/legal-operations/diary?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("CLIENT_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.client.findMany({
            where: {
              OR: [{ name: ci(query) }, { email: ci(query) }, { phone: ci(query) }, { contactPerson: ci(query) }],
            },
            orderBy: { name: "asc" },
            take: FETCH_LIMIT,
            select: { id: true, name: true, type: true, email: true, phone: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: joinParts([statusLabel(row.type), row.email ?? row.phone]),
              href: listHref("/admin/legal-operations/clients", row.name),
              badge: "Client",
            }));
          return makeGroup("clients", "Clients", items, `/admin/legal-operations/clients?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("COURT_VIEW")) {
      scopeQueries.push(
        (async () => {
          const [judges, courts] = await Promise.all([
            db.judge.findMany({
              where: { OR: [{ name: ci(query) }, { court: { is: { name: ci(query) } } }] },
              orderBy: { name: "asc" },
              take: FETCH_LIMIT,
              select: { id: true, name: true, court: { select: { name: true } } },
            }),
            db.court.findMany({
              where: {
                OR: [
                  { name: ci(query) },
                  { location: ci(query) },
                  { jurisdiction: ci(query) },
                  { level: ci(query) },
                ],
              },
              orderBy: { name: "asc" },
              take: FETCH_LIMIT,
              select: { id: true, name: true, level: true, location: true },
            }),
          ]);
          type CourtDirRow = { id: string; title: string; text: string; subtitle: string; href: string; badge: string; kind: "judge" | "court" };
          const combined: CourtDirRow[] = [
            ...judges.map((judge): CourtDirRow => ({
              id: `judge:${judge.id}`,
              title: judge.name,
              text: judge.name,
              subtitle: joinParts([judge.court?.name ?? null, "Judge"], "Judge"),
              href: listHref("/admin/legal-operations/courts", judge.name),
              badge: "Judge",
              kind: "judge",
            })),
            ...courts.map((court): CourtDirRow => ({
              id: `court:${court.id}`,
              title: court.name,
              text: court.name,
              subtitle: joinParts([court.level, court.location], "Court"),
              href: listHref("/admin/legal-operations/courts", court.name),
              badge: "Court",
              kind: "court",
            })),
          ];
          const items = rankRows(combined, query, (row) => row.text)
            .slice(0, GROUP_LIMIT)
            .map(({ id, title, subtitle, href, badge }) => ({ id, title, subtitle, href, badge }));
          return makeGroup("courts", "Courts & judges", items, `/admin/legal-operations/courts?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("LEGAL_STAFF_VIEW")) {
      scopeQueries.push(
        (async () => {
          const terms = query.split(" ").filter(Boolean).slice(0, 6);
          const termAnd: Prisma.LegalStaffWhereInput[] = terms.map((term) => ({
            OR: [
              { firstName: ci(term) },
              { lastName: ci(term) },
              { otherNames: ci(term) },
              { staffCode: ci(term) },
              { workEmail: ci(term) },
              { jobTitle: ci(term) },
            ],
          }));
          const rows = await db.legalStaff.findMany({
            where: { AND: termAnd },
            orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
            take: FETCH_LIMIT,
            select: {
              id: true,
              firstName: true,
              lastName: true,
              staffCode: true,
              jobTitle: true,
              role: true,
              status: true,
            },
          });
          const fullName = (row: { firstName: string; lastName: string }) => `${row.firstName} ${row.lastName}`.trim();
          const items = rankRows(rows, query, (row) => fullName(row))
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: fullName(row),
              subtitle: joinParts([row.jobTitle, row.staffCode]),
              href: listHref("/admin/legal-operations/staff", fullName(row)),
              badge: row.status === "ACTIVE" ? statusLabel(row.role) : statusLabel(row.status),
            }));
          return makeGroup("staff", "Staff directory", items, `/admin/legal-operations/staff?q=${encQuery}`);
        })(),
      );
    }

    if (lctx && canLegal("DOCUMENT_VIEW") && canLegal("MATTER_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.documents.findMany({
            where: {
              AND: [
                { matterId: { not: null }, matter: { is: matterScopeWhere(lctx) } },
                {
                  OR: [
                    { title: ci(query) },
                    { description: ci(query) },
                    { media: { is: { originalFilename: ci(query) } } },
                  ],
                },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: FETCH_LIMIT,
            select: {
              id: true,
              title: true,
              matterId: true,
              kind: true,
              matter: { select: { number: true, title: true } },
              media: { select: { originalFilename: true } },
            },
          });
          const items = rankRows(rows, query, (row) => `${row.title} ${row.media.originalFilename ?? ""}`)
            .slice(0, GROUP_LIMIT)
            .flatMap((row) =>
              row.matterId
                ? [{
                    id: row.id,
                    title: row.title,
                    subtitle: joinParts([row.matter?.number ?? null, row.media.originalFilename ?? null]),
                    href: `/admin/legal-operations/matters/${row.matterId}`,
                    badge: statusLabel(row.kind),
                  }]
                : [],
            );
          return makeGroup("documents", "Matter documents", items);
        })(),
      );
    }

    if (canCms("ENQUIRY_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.enquiry.findMany({
            where: { OR: [{ name: ci(query) }, { email: ci(query) }, { subject: ci(query) }, { message: ci(query) }] },
            orderBy: { createdAt: "desc" },
            take: FETCH_LIMIT,
            select: { id: true, name: true, email: true, subject: true, status: true },
          });
          const items = rankRows(rows, query, (row) => row.subject || row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.subject || `Enquiry from ${row.name}`,
              subtitle: `${row.name} · ${row.email}`,
              href: `/admin/enquiries/${row.id}`,
              badge: statusLabel(row.status),
            }));
          return makeGroup("enquiries", "Website enquiries", items, `/admin/enquiries?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("INSIGHT_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("INSIGHT_EDIT");
          const rows = await db.article.findMany({
            where: {
              OR: [
                { title: ci(query) },
                { slug: ci(query) },
                { excerpt: ci(query) },
                { author: { is: { name: ci(query) } } },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: FETCH_LIMIT,
            select: {
              id: true,
              title: true,
              status: true,
              author: { select: { name: true } },
            },
          });
          const items = rankRows(rows, query, (row) => row.title)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([row.author.name, row.status === "PUBLISHED" ? null : statusLabel(row.status)]),
              href: canEdit ? `/admin/insights/${row.id}` : listHref("/admin/insights", row.title),
              badge: "Insight",
            }));
          return makeGroup("insights", "Insights & articles", items, `/admin/insights?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("PRACTICE_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("PRACTICE_EDIT");
          const rows = await db.practiceArea.findMany({
            where: { OR: [{ name: ci(query) }, { slug: ci(query) }, { summary: ci(query) }] },
            orderBy: { name: "asc" },
            take: FETCH_LIMIT,
            select: { id: true, name: true, status: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: row.status === "PUBLISHED" ? "Published on website" : `Status: ${statusLabel(row.status)}`,
              href: canEdit ? `/admin/practice-areas/${row.id}` : listHref("/admin/practice-areas", row.name),
              badge: "Practice area",
            }));
          return makeGroup("practice", "Practice areas", items, `/admin/practice-areas?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("TEAM_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("TEAM_EDIT");
          const rows = await db.teamMember.findMany({
            where: {
              OR: [
                { name: ci(query) },
                { slug: ci(query) },
                { title: ci(query) },
                { position: ci(query) },
                { email: ci(query) },
              ],
            },
            orderBy: { name: "asc" },
            take: FETCH_LIMIT,
            select: { id: true, name: true, title: true, status: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: joinParts([row.title, row.status !== "PUBLISHED" ? statusLabel(row.status) : null]),
              href: canEdit ? `/admin/team/${row.id}` : listHref("/admin/team", row.name),
              badge: "Website profile",
            }));
          return makeGroup("team", "Website team profiles", items, `/admin/team?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("REPORT_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("REPORT_EDIT");
          const rows = await db.monthlyReport.findMany({
            where: {
              OR: [
                { title: ci(query) },
                { slug: ci(query) },
                { issueLabel: ci(query) },
                { summary: ci(query) },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: FETCH_LIMIT,
            select: { id: true, title: true, issueLabel: true, status: true },
          });
          const items = rankRows(rows, query, (row) => row.title)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([row.issueLabel, row.status !== "PUBLISHED" ? statusLabel(row.status) : null]),
              href: canEdit ? `/admin/reports/${row.id}` : listHref("/admin/reports", row.title),
              badge: "Report",
            }));
          return makeGroup("reports", "Monthly reports", items, `/admin/reports?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("CAREER_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("CAREER_EDIT");
          const rows = await db.job.findMany({
            where: {
              OR: [
                { title: ci(query) },
                { slug: ci(query) },
                { department: ci(query) },
                { location: ci(query) },
                { summary: ci(query) },
              ],
            },
            orderBy: { updatedAt: "desc" },
            take: FETCH_LIMIT,
            select: { id: true, title: true, department: true, location: true, status: true },
          });
          const items = rankRows(rows, query, (row) => row.title)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.title,
              subtitle: joinParts([row.department, row.location, row.status !== "PUBLISHED" ? statusLabel(row.status) : null]),
              href: canEdit ? `/admin/careers/${row.id}` : listHref("/admin/careers", row.title),
              badge: "Vacancy",
            }));
          return makeGroup("careers", "Careers & vacancies", items, `/admin/careers?q=${encQuery}`);
        })(),
      );
      scopeQueries.push(
        (async () => {
          const rows = await db.jobApplication.findMany({
            where: {
              OR: [
                { fullName: ci(query) },
                { email: ci(query) },
                { job: { is: { title: ci(query) } } },
              ],
            },
            orderBy: { createdAt: "desc" },
            take: FETCH_LIMIT,
            select: {
              id: true,
              fullName: true,
              email: true,
              status: true,
              job: { select: { title: true } },
            },
          });
          const items = rankRows(rows, query, (row) => row.fullName)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.fullName,
              subtitle: joinParts([row.email, row.job?.title ?? null]),
              href: `/admin/careers/applications/${row.id}`,
              badge: statusLabel(row.status),
            }));
          return makeGroup("applications", "Job applications", items);
        })(),
      );
    }

    if (canCms("MEDIA_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.media.findMany({
            where: { OR: [{ title: ci(query) }, { alt: ci(query) }, { originalFilename: ci(query) }] },
            orderBy: { createdAt: "desc" },
            take: FETCH_LIMIT,
            select: { id: true, title: true, alt: true, originalFilename: true, kind: true },
          });
          const items = rankRows(rows, query, (row) => `${row.title ?? ""} ${row.originalFilename ?? ""}`)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.title || row.originalFilename || row.alt || "Media asset",
              subtitle: joinParts([row.originalFilename, row.alt && row.alt !== row.title ? row.alt : null]),
              href: `/admin/media/${row.id}`,
              badge: statusLabel(row.kind),
            }));
          return makeGroup("media", "Media library", items, `/admin/media?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("CATEGORY_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("CATEGORY_EDIT");
          const rows = await db.category.findMany({
            where: { OR: [{ name: ci(query) }, { slug: ci(query) }] },
            orderBy: { name: "asc" },
            take: 8,
            select: { id: true, name: true, slug: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: `Slug: ${row.slug}`,
              href: canEdit ? `/admin/categories/${row.id}` : listHref("/admin/categories", row.name),
              badge: "Category",
            }));
          return makeGroup("categories", "Categories", items, `/admin/categories?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("TAG_VIEW")) {
      scopeQueries.push(
        (async () => {
          const canEdit = canCms("TAG_EDIT");
          const rows = await db.tag.findMany({
            where: { OR: [{ name: ci(query) }, { slug: ci(query) }] },
            orderBy: { name: "asc" },
            take: 8,
            select: { id: true, name: true, slug: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: `Slug: ${row.slug}`,
              href: canEdit ? `/admin/tags/${row.id}` : listHref("/admin/tags", row.name),
              badge: "Tag",
            }));
          return makeGroup("tags", "Tags", items, `/admin/tags?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("NEWSLETTER_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.subscriber.findMany({
            where: { email: ci(query) },
            orderBy: { createdAt: "desc" },
            take: FETCH_LIMIT,
            select: { id: true, email: true, status: true, source: true },
          });
          const items = rankRows(rows, query, (row) => row.email)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.email,
              subtitle: row.source ? `Source: ${row.source}` : "Newsletter subscriber",
              href: listHref("/admin/newsletter", row.email),
              badge: statusLabel(row.status),
            }));
          return makeGroup("newsletter", "Newsletter subscribers", items, `/admin/newsletter?q=${encQuery}`);
        })(),
      );
    }

    if (canCms("ADMIN_VIEW")) {
      scopeQueries.push(
        (async () => {
          const rows = await db.adminUser.findMany({
            where: { OR: [{ name: ci(query) }, { email: ci(query) }] },
            orderBy: { name: "asc" },
            take: FETCH_LIMIT,
            select: { id: true, name: true, email: true, role: true },
          });
          const items = rankRows(rows, query, (row) => row.name)
            .slice(0, GROUP_LIMIT)
            .map((row) => ({
              id: row.id,
              title: row.name,
              subtitle: row.email,
              href: listHref("/admin/administrators", row.email),
              badge: statusLabel(row.role),
            }));
          return makeGroup("admins", "Administrators", items, `/admin/administrators?q=${encQuery}`);
        })(),
      );
    }

    const resolved = await Promise.all(scopeQueries);
    const groups: AdminSearchGroup[] = resolved.filter((group): group is AdminSearchGroup => group !== null);

    const pages = pagesGroup(role, legalRole, query);
    if (pages) groups.push(pages);

    return NextResponse.json({ query, groups });
  } catch (error) {
    console.error("[admin-search] search failed", error);
    return NextResponse.json({ error: "SEARCH_FAILED" }, { status: 500 });
  }
}
