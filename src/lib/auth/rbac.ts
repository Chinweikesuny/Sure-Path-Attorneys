import type { AdminRole } from "@prisma/client";

/**
 * RBAC — Role-Based Access Control.
 *
 * Permissions are explicit, centrally enumerated and enforced exclusively
 * server-side. No role, permission or "isAdmin" flag is ever trusted from the
 * browser. Pages and route handlers resolve the authenticated administrator
 * from the server-side session, look up the authoritative `AdminUser` row and
 * test these permissions.
 *
 * The permission set is deliberately small and maps 1:1 to the Phase-5 CMS
 * capabilities (Team, Practice Areas, Insights, Reports, Careers, Media, Site
 * and Administration).
 */

/** Every permission in the system (single source of truth). */
export const PERMISSIONS = [
  // Team
  "TEAM_VIEW",
  "TEAM_CREATE",
  "TEAM_EDIT",
  "TEAM_DELETE",
  "TEAM_PUBLISH",
  // Practice Areas
  "PRACTICE_VIEW",
  "PRACTICE_CREATE",
  "PRACTICE_EDIT",
  "PRACTICE_DELETE",
  "PRACTICE_PUBLISH",
  // Insights
  "INSIGHT_VIEW",
  "INSIGHT_CREATE",
  "INSIGHT_EDIT",
  "INSIGHT_DELETE",
  "INSIGHT_PUBLISH",
  // Taxonomy (Phase 14 — Category / Tag management)
  "CATEGORY_VIEW",
  "CATEGORY_CREATE",
  "CATEGORY_EDIT",
  "CATEGORY_REORDER",
  "CATEGORY_DELETE",
  "TAG_VIEW",
  "TAG_CREATE",
  "TAG_EDIT",
  "TAG_DELETE",
  // Reports
  "REPORT_VIEW",
  "REPORT_CREATE",
  "REPORT_EDIT",
  "REPORT_DELETE",
  "REPORT_PUBLISH",
  // Careers
  "CAREER_VIEW",
  "CAREER_CREATE",
  "CAREER_EDIT",
  "CAREER_DELETE",
  "CAREER_PUBLISH",
  // Media
  "MEDIA_VIEW",
  "MEDIA_UPLOAD",
  "MEDIA_EDIT",
  "MEDIA_DELETE",
  // Enquiries (Phase 7 — Contact / Enquiries CMS)
  "ENQUIRY_VIEW",
  "ENQUIRY_MANAGE",
  "ENQUIRY_DELETE",
  // Newsletter (Phase 15 — subscribers / double opt-in). View requires the
  // administrator tier; manage covers unsubscribe, reactivate, delete and
  // CSV export — subscriber emails are personal data, so EDITOR is excluded.
  "NEWSLETTER_VIEW",
  "NEWSLETTER_MANAGE",
  // Phase 23: sending a broadcast is a high-impact, personal-data action, so
  // only the administrator tier (SUPER_ADMIN/ADMIN) may send; EDITOR never does.
  "NEWSLETTER_SEND",
  // Site
  "SITE_SETTINGS_VIEW",
  "SITE_SETTINGS_EDIT",
  // Administration
  "ADMIN_VIEW",
  "ADMIN_INVITE",
  "ADMIN_EDIT",
  "ADMIN_SUSPEND",
  "ADMIN_REMOVE",
  // Audit
  "AUDIT_VIEW",
  // Administrator account security (Phase 16). Grants only control visibility
  // of the "Account Security" nav item; actual access to `/admin/security` is
  // gated by `requireAdmin()` (any ACTIVE administrator) because a password is
  // personal to the administrator themselves — never managed by another admin.
  "SECURITY_MANAGE",
  // Legal operations: client and matter information is restricted to the administrator tier.
  "LEGAL_STAFF_VIEW", "LEGAL_STAFF_MANAGE",
  "CLIENT_VIEW", "CLIENT_MANAGE",
  "MATTER_VIEW", "MATTER_MANAGE",
  "COURT_VIEW", "COURT_MANAGE",
  "DIARY_VIEW", "DIARY_MANAGE", "TASK_VIEW", "TASK_MANAGE",
  "ACTIVITY_VIEW", "ACTIVITY_MANAGE", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** All content-management permissions (used to build role grants). */
const CONTENT_PERMISSIONS: readonly Permission[] = [
  "TEAM_VIEW",
  "TEAM_CREATE",
  "TEAM_EDIT",
  "TEAM_DELETE",
  "TEAM_PUBLISH",
  "PRACTICE_VIEW",
  "PRACTICE_CREATE",
  "PRACTICE_EDIT",
  "PRACTICE_DELETE",
  "PRACTICE_PUBLISH",
  "INSIGHT_VIEW",
  "INSIGHT_CREATE",
  "INSIGHT_EDIT",
  "INSIGHT_DELETE",
  "INSIGHT_PUBLISH",
  "REPORT_VIEW",
  "REPORT_CREATE",
  "REPORT_EDIT",
  "REPORT_DELETE",
  "REPORT_PUBLISH",
  "CAREER_VIEW",
  "CAREER_CREATE",
  "CAREER_EDIT",
  "CAREER_DELETE",
  "CAREER_PUBLISH",
];

/** Content-management permissions WITHOUT destructive actions (deletion). */
const CONTENT_NON_DESTRUCTIVE: readonly Permission[] = [
  "TEAM_VIEW",
  "TEAM_CREATE",
  "TEAM_EDIT",
  "TEAM_PUBLISH",
  "PRACTICE_VIEW",
  "PRACTICE_CREATE",
  "PRACTICE_EDIT",
  "PRACTICE_PUBLISH",
  "INSIGHT_VIEW",
  "INSIGHT_CREATE",
  "INSIGHT_EDIT",
  "INSIGHT_PUBLISH",
  "REPORT_VIEW",
  "REPORT_CREATE",
  "REPORT_EDIT",
  "REPORT_PUBLISH",
  "CAREER_VIEW",
  "CAREER_CREATE",
  "CAREER_EDIT",
  "CAREER_PUBLISH",
];

/**
 * Taxonomy permissions — full grants for ADMIN (and SUPER_ADMIN). Categories
 * and Tags classify Insights articles; they map onto the doctrineless,
 * non-status taxonomy entities (Phase 14).
 */
const TAXONOMY_PERMISSIONS: readonly Permission[] = [
  "CATEGORY_VIEW",
  "CATEGORY_CREATE",
  "CATEGORY_EDIT",
  "CATEGORY_REORDER",
  "CATEGORY_DELETE",
  "TAG_VIEW",
  "TAG_CREATE",
  "TAG_EDIT",
  "TAG_DELETE",
];

/** Taxonomy permissions WITHOUT destructive actions (deletion). */
const TAXONOMY_NON_DESTRUCTIVE: readonly Permission[] = [
  "CATEGORY_VIEW",
  "CATEGORY_CREATE",
  "CATEGORY_EDIT",
  "CATEGORY_REORDER",
  "TAG_VIEW",
  "TAG_CREATE",
  "TAG_EDIT",
];

/**
 * Default role → permission grants.
 *
 * SUPER_ADMIN — full administrative control.
 * ADMIN       — broad CMS control (all content incl. delete/publish, media,
 *               audit view, admin view/invite) but cannot manage the security
 *               critical surfaces only SUPER_ADMIN gets (site settings edit,
 *               admin edit/suspend/remove) — and the invite service enforces
 *               that an ADMIN can never create a SUPER_ADMIN.
 * EDITOR      — content management only (create/edit/publish, no deletion)
 *               plus media view/upload. No admin, security, audit or site edit.
 *
 * Deviations from the suggested defaults (documented):
 *   - ADMIN retains AUDIT_VIEW (read-only) so they can self-inspect audit
 *     trails; only SUPER_ADMIN can write/configure security settings.
 *   - EDITOR keeps delete out entirely to keep destructive actions audit-safe
 *     at the ADMIN+ tier; EDITOR still gets upload (creating media records).
 */
export const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  ADMIN: [
    ...CONTENT_PERMISSIONS,
    ...TAXONOMY_PERMISSIONS,
    "MEDIA_VIEW",
    "MEDIA_UPLOAD",
    "MEDIA_EDIT",
    "MEDIA_DELETE",
    "ENQUIRY_VIEW",
    "ENQUIRY_MANAGE",
    "ENQUIRY_DELETE",
    "NEWSLETTER_VIEW",
    "NEWSLETTER_MANAGE",
    "NEWSLETTER_SEND",
    "SITE_SETTINGS_VIEW",
    "ADMIN_VIEW",
    "ADMIN_INVITE",
    "AUDIT_VIEW",
    "SECURITY_MANAGE",
    "LEGAL_STAFF_VIEW", "LEGAL_STAFF_MANAGE",
    "CLIENT_VIEW", "CLIENT_MANAGE",
    "MATTER_VIEW", "MATTER_MANAGE",
    "COURT_VIEW", "COURT_MANAGE",
    "DIARY_VIEW", "DIARY_MANAGE", "TASK_VIEW", "TASK_MANAGE",
    "ACTIVITY_VIEW", "ACTIVITY_MANAGE", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
  ],
  EDITOR: [...CONTENT_NON_DESTRUCTIVE, ...TAXONOMY_NON_DESTRUCTIVE, "MEDIA_VIEW", "MEDIA_UPLOAD", "ENQUIRY_VIEW", "ENQUIRY_MANAGE", "SITE_SETTINGS_VIEW", "SECURITY_MANAGE"],
  MANAGING_PARTNER: [],
  PARTNER: [],
  SENIOR_ASSOCIATE: [],
  ASSOCIATE: [],
  ADMINISTRATIVE_STAFF: [],
  TRAINEE_ASSOCIATE: [],
  LEGAL_USER: [],
};

/** Rank used for hierarchy checks (higher outranks lower). */
export const ROLE_RANK: Record<AdminRole, number> = {
  SUPER_ADMIN: 3,
  ADMIN: 2,
  EDITOR: 1,
  MANAGING_PARTNER: 0,
  PARTNER: 0,
  SENIOR_ASSOCIATE: 0,
  ASSOCIATE: 0,
  ADMINISTRATIVE_STAFF: 0,
  TRAINEE_ASSOCIATE: 0,
  LEGAL_USER: 0,
};

export function rolePermissions(role: AdminRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: AdminRole, permission: Permission): boolean {
  return rolePermissions(role).includes(permission);
}

/**
 * Whether `actor` may manage (invite/edit/suspend/remove) a target role.
 * An actor can only act on strictly lower-ranked roles. This prevents ADMIN
 * escalation and also guards against a SUPER_ADMIN being managed by anyone
 * other than an equal SUPER_ADMIN that we choose to restrict further: we
 * require strictly greater rank, so SUPER_ADMIN cannot manage each other here.
 */
export function canManageRole(actor: AdminRole, target: AdminRole): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[target];
}