import { hasPermission, type Permission } from "@/lib/auth/rbac";
import type { AdminRole, LegalStaffRole } from "@prisma/client";
import { legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";

/**
 * Single source of truth for the admin (CMS) navigation. Each entry declares
 * the minimum permission required to see the item in the sidebar AND to access
 * the route page (the page itself enforces it server-side via
 * `requirePermission`). This keeps the chrome and the server guard consistent.
 *
 * Label/description text is intentionally editorial, not emoji-based.
 */

export type AdminNavSection =
  | "Legal Operations"
  | "Overview"
  | "Content"
  | "Administration";

export type AdminNavItem = {
  /** URL path, e.g. `/admin/team`. */
  href: string;
  /** Sidebar label. */
  label: string;
  /** Short descriptor shown as a tooltip/title only. */
  description: string;
  /** CMS permission required for this item. */
  permission: Permission;
  /** Alternative permission for the independent Legal Operations role matrix. */
  legalPermission?: Permission;
  /** Breadcrumb trail shown in the top bar (excluding "/admin"). */
  breadcrumb: string;
};

export type AdminNavGroup = {
  section: AdminNavSection;
  items: AdminNavItem[];
};

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    section: "Legal Operations",
    items: [
      { href: "/admin", label: "Operations Dashboard", description: "The firm's daily operational command centre", permission: "TEAM_VIEW", legalPermission: "COURT_VIEW", breadcrumb: "Dashboard" },
      { href: "/admin/legal-operations/staff", label: "Staff Directory", description: "Internal legal personnel", permission: "LEGAL_STAFF_VIEW", legalPermission: "LEGAL_STAFF_VIEW", breadcrumb: "Staff Directory" },
      { href: "/admin/legal-operations/clients", label: "Clients", description: "Client and contact records", permission: "CLIENT_VIEW", legalPermission: "CLIENT_VIEW", breadcrumb: "Clients" },
      { href: "/admin/legal-operations/matters", label: "Matters", description: "Cases, briefs and engagements", permission: "MATTER_VIEW", legalPermission: "MATTER_VIEW", breadcrumb: "Matters" },
      { href: "/admin/legal-operations/courts", label: "Courts & Judges", description: "Court and judicial officer directory", permission: "COURT_VIEW", legalPermission: "COURT_VIEW", breadcrumb: "Courts & Judges" },
      { href: "/admin/legal-operations/diary", label: "Court Diary", description: "Hearings, deadlines and appointments", permission: "DIARY_VIEW", legalPermission: "DIARY_VIEW", breadcrumb: "Court Diary" },
      { href: "/admin/legal-operations/tasks", label: "Tasks & Assignments", description: "Matter assignments and deadlines", permission: "TASK_VIEW", legalPermission: "TASK_VIEW", breadcrumb: "Tasks" },
      { href: "/admin/analytics", label: "Legal Analytics", description: "Matter portfolio and performed work", permission: "MATTER_VIEW", legalPermission: "MATTER_VIEW", breadcrumb: "Analytics" },
    ],
  },
  {
    section: "Overview",
    items: [
      {
        href: "/admin",
        label: "Dashboard",
        description: "Website administration overview",
        permission: "TEAM_VIEW",
        breadcrumb: "Dashboard",
      },
      {
        href: "/admin/analytics",
        label: "Analytics",
        description: "Lead-operations figures",
        permission: "ENQUIRY_VIEW",
        breadcrumb: "Analytics",
      },
      {
        href: "/admin/notifications",
        label: "Notifications",
        description: "Attention items for you",
        permission: "TEAM_VIEW",
        breadcrumb: "Notifications",
      },
    ],
  },
  {
    section: "Content",
    items: [
      { href: "/admin/team", label: "Our People", description: "Team members", permission: "TEAM_VIEW", breadcrumb: "Our People" },
      { href: "/admin/practice-areas", label: "Practice Areas", description: "Practice area profiles", permission: "PRACTICE_VIEW", breadcrumb: "Practice Areas" },
      { href: "/admin/insights", label: "Insights", description: "Articles & publications", permission: "INSIGHT_VIEW", breadcrumb: "Insights" },
      { href: "/admin/categories", label: "Categories", description: "Insight categories", permission: "CATEGORY_VIEW", breadcrumb: "Categories" },
      { href: "/admin/tags", label: "Tags", description: "Insight tags", permission: "TAG_VIEW", breadcrumb: "Tags" },
      { href: "/admin/reports", label: "Monthly Reports", description: "Monthly insight reports", permission: "REPORT_VIEW", breadcrumb: "Monthly Reports" },
      { href: "/admin/careers", label: "Careers", description: "Vacancies & applications", permission: "CAREER_VIEW", breadcrumb: "Careers" },
      { href: "/admin/media", label: "Media Library", description: "Uploaded assets", permission: "MEDIA_VIEW", breadcrumb: "Media Library" },
      { href: "/admin/enquiries", label: "Enquiries", description: "Website contact submissions", permission: "ENQUIRY_VIEW", breadcrumb: "Enquiries" },
      { href: "/admin/newsletter", label: "Newsletter", description: "Subscribers & mailing list", permission: "NEWSLETTER_VIEW", breadcrumb: "Newsletter" },
    ],
  },
  {
    section: "Administration",
    items: [
      { href: "/admin/administrators", label: "Administrators", description: "Administrator directory", permission: "ADMIN_VIEW", breadcrumb: "Administrators" },
      { href: "/admin/security", label: "Account Security", description: "Your sign-in password", permission: "SECURITY_MANAGE", breadcrumb: "Account Security" },
      { href: "/admin/audit", label: "Audit Log", description: "Administrative action trail", permission: "AUDIT_VIEW", breadcrumb: "Audit Log" },
      { href: "/admin/settings", label: "Site Settings", description: "Site configuration", permission: "SITE_SETTINGS_VIEW", breadcrumb: "Site Settings" },
    ],
  },
];

/**
 * Navigation is filtered on the server. Legal permissions remain independent
 * from CMS permissions; a legal profile never inherits CMS access.
 */
export function navGroupsForRole(
  role: AdminRole,
  legalRole: LegalStaffRole | "SUPER_ADMIN" | null = null,
): AdminNavGroup[] {
  return ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (group.section === "Legal Operations") {
        if (role === "SUPER_ADMIN" || legalRole === "SUPER_ADMIN") return true;
        return legalRole !== null && legalRoleHasPermission(legalRole, item.legalPermission ?? item.permission);
      }
      // A linked legal user sees one dashboard entry, in the first section.
      if (item.href === "/admin" && legalRole !== null) return false;
      if (
        item.href === "/admin/analytics" &&
        legalRole !== null &&
        (legalRole === "SUPER_ADMIN" || legalRoleHasPermission(legalRole, "MATTER_VIEW"))
      ) return false;
      return hasPermission(role, item.permission);
    }),
  })).filter((group) => group.items.length > 0);
}

/** All admin hrefs (for locating the active item). */
export function allAdminHrefs(): string[] {
  return ADMIN_NAV.flatMap((group) => group.items.map((item) => item.href));
}

/** Resolve a breadcrumb + label for a given admin path. */
export function navItemForPath(pathname: string): AdminNavItem | undefined {
  const matches = ADMIN_NAV.flatMap((group) => group.items)
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0];
}
