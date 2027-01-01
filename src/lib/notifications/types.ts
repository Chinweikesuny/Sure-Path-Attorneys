import { AdminNotificationType, type AdminNotification } from "@prisma/client";

/**
 * Admin notification domain (Phase 19).
 *
 * Notification kinds map 1:1 to implemented Phase 19 events. The payload is an
 * attention aid only: it carries fleet-safe display labels (a person's name and
 * a title are operationally necessary labels the firm's own admin views already
 * surface) but NEVER the underlying lead content — no enquiry body, no cover
 * letter, no CV reference, no email/phone where they can be avoided, and no
 * object-storage keys or private URLs.
 *
 * This module is pure/framework-free so it is unit-testable.
 */

/** The phase-19 notification kinds (must stay aligned with the Prisma enum). */
export const ADMIN_NOTIFICATION_TYPES: readonly AdminNotificationType[] = [
  AdminNotificationType.ENQUIRY_ASSIGNED,
  AdminNotificationType.APPLICATION_SUBMITTED,
  AdminNotificationType.REPORT_LEAD_CAPTURED,
];

export function isAdminNotificationType(
  value: unknown,
): value is AdminNotificationType {
  return (
    typeof value === "string" &&
    (ADMIN_NOTIFICATION_TYPES as readonly string[]).includes(value)
  );
}

/** Safe label length ceilings — long user input is truncated, never persisted raw. */
export const NOTIFICATION_LABEL_LIMITS = {
  name: 80,
  title: 100,
} as const;

/** Truncate a display label without splitting a UTF-16 surrogate pair. */
export function truncateLabel(value: string, max: number): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  let end = max;
  while (end > 0 && end < cleaned.length && (cleaned.charCodeAt(end) & 0xfc00) === 0xdc00) {
    end -= 1;
  }
  return `${cleaned.slice(0, end)}…`;
}

/** Payload for ENQUIRY_ASSIGNED. */
export type EnquiryAssignedPayload = {
  type: typeof AdminNotificationType.ENQUIRY_ASSIGNED;
  enquiryId: string;
  /** Submitter name — the same label the admin enquiry view already shows. */
  name: string;
  assignedByName: string;
  assignedToName: string;
};

/** Payload for APPLICATION_SUBMITTED. */
export type ApplicationSubmittedPayload = {
  type: typeof AdminNotificationType.APPLICATION_SUBMITTED;
  applicationId: string;
  jobTitle: string;
  applicantName: string;
};

/** Payload for REPORT_LEAD_CAPTURED. */
export type ReportLeadCapturedPayload = {
  type: typeof AdminNotificationType.REPORT_LEAD_CAPTURED;
  reportId: string;
  reportTitle: string;
  leadName: string;
};

export type AdminNotificationPayload =
  | EnquiryAssignedPayload
  | ApplicationSubmittedPayload
  | ReportLeadCapturedPayload;

export type AdminNotificationTypeValue = AdminNotificationPayload["type"];

/** Human heading for a notification of the given kind. */
export function notificationKindLabel(type: AdminNotificationType): string {
  switch (type) {
    case AdminNotificationType.ENQUIRY_ASSIGNED:
      return "Enquiry assignment";
    case AdminNotificationType.APPLICATION_SUBMITTED:
      return "New job application";
    case AdminNotificationType.REPORT_LEAD_CAPTURED:
      return "New report lead";
    case AdminNotificationType.MATTER_CREATED:
      return "Matter created";
    case AdminNotificationType.MATTER_ASSIGNED:
      return "Matter assignment";
    case AdminNotificationType.TASK_ASSIGNED:
      return "Task assignment";
    case AdminNotificationType.TASK_DUE:
      return "Task due";
    case AdminNotificationType.DOCUMENT_UPLOADED:
      return "Document uploaded";
    case AdminNotificationType.COMMENT_ADDED:
      return "Legal comment";
    case AdminNotificationType.HEARING_REMINDER:
      return "Hearing reminder";
  }
}

/**
 * Admin link for the entity a notification points at. Built purely from the
 * row's type + entityId so the browser never supplies a target path.
 */
export function notificationHref(
  type: AdminNotificationType,
  entityId: string,
): string {
  switch (type) {
    case AdminNotificationType.ENQUIRY_ASSIGNED:
      return `/admin/enquiries/${entityId}`;
    case AdminNotificationType.APPLICATION_SUBMITTED:
      return `/admin/careers/applications/${entityId}`;
    case AdminNotificationType.REPORT_LEAD_CAPTURED:
      return `/admin/reports/${entityId}/leads`;
    case AdminNotificationType.MATTER_CREATED:
    case AdminNotificationType.MATTER_ASSIGNED:
      return `/admin/legal-operations/matters/${entityId}`;
    case AdminNotificationType.TASK_ASSIGNED:
    case AdminNotificationType.TASK_DUE:
      return "/admin/legal-operations/tasks";
    case AdminNotificationType.DOCUMENT_UPLOADED:
    case AdminNotificationType.COMMENT_ADDED:
      return "/admin/legal-operations";
    case AdminNotificationType.HEARING_REMINDER:
      return "/admin/legal-operations/diary";
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parse + validate a stored payload against the row's kind. Rows written by
 * this service are trusted, but a defensive parse keeps the render layer
 * independent of whatever JSON happens to be in the column.
 */
export function parseNotificationPayload(
  notification: Pick<AdminNotification, "type" | "payload">,
): AdminNotificationPayload | null {
  const payload = notification.payload;
  if (!isObject(payload) || payload.type !== notification.type) return null;

  switch (notification.type) {
    case AdminNotificationType.ENQUIRY_ASSIGNED: {
      const { enquiryId, name, assignedByName, assignedToName } = payload;
      if (
        [enquiryId, name, assignedByName, assignedToName].every(
          (v) => typeof v === "string",
        )
      ) {
        return {
          type: AdminNotificationType.ENQUIRY_ASSIGNED,
          enquiryId: enquiryId as string,
          name: name as string,
          assignedByName: assignedByName as string,
          assignedToName: assignedToName as string,
        };
      }
      return null;
    }
    case AdminNotificationType.APPLICATION_SUBMITTED: {
      const { applicationId, jobTitle, applicantName } = payload;
      if (
        [applicationId, jobTitle, applicantName].every(
          (v) => typeof v === "string",
        )
      ) {
        return {
          type: AdminNotificationType.APPLICATION_SUBMITTED,
          applicationId: applicationId as string,
          jobTitle: jobTitle as string,
          applicantName: applicantName as string,
        };
      }
      return null;
    }
    case AdminNotificationType.REPORT_LEAD_CAPTURED: {
      const { reportId, reportTitle, leadName } = payload;
      if ([reportId, reportTitle, leadName].every((v) => typeof v === "string")) {
        return {
          type: AdminNotificationType.REPORT_LEAD_CAPTURED,
          reportId: reportId as string,
          reportTitle: reportTitle as string,
          leadName: leadName as string,
        };
      }
      return null;
    }
    default:
      return null;
  }
}

/** Short, safe, human-readable description derived from the payload. */
export function notificationDescription(
  notification: Pick<AdminNotification, "type" | "payload">,
): string {
  const payload = parseNotificationPayload(notification);
  switch (notification.type) {
    case AdminNotificationType.ENQUIRY_ASSIGNED: {
      if (!payload || payload.type !== notification.type) {
        return "An enquiry was assigned to you.";
      }
      return `${payload.name} assigned by ${payload.assignedByName}.`;
    }
    case AdminNotificationType.APPLICATION_SUBMITTED: {
      if (!payload || payload.type !== notification.type) {
        return "A new application was submitted.";
      }
      return `${payload.applicantName} applied for ${payload.jobTitle}.`;
    }
    case AdminNotificationType.REPORT_LEAD_CAPTURED: {
      if (!payload || payload.type !== notification.type) {
        return "A new premium report lead was captured.";
      }
      return `${payload.leadName} requested ${payload.reportTitle}.`;
    }
    default:
      return "A Legal Operations update needs your attention.";
  }
}