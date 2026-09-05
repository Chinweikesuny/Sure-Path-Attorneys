import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getApplicationAdmin } from "@/lib/admin/applications";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
  AdminCard,
} from "@/components/admin/ui";
import { ApplicationStatusEditor } from "@/components/admin/careers/application-status-editor";
import { CvDownloadButton } from "@/components/admin/careers/cv-download-button";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ applicationId: string }> };

const STATUS_TONE: Record<string, "success" | "neutral" | "warning" | "danger" | "navy" | "gold"> = {
  SUBMITTED: "neutral",
  UNDER_REVIEW: "navy",
  SHORTLISTED: "gold",
  INTERVIEW: "gold",
  OFFERED: "success",
  REJECTED: "danger",
  WITHDRAWN: "warning",
};

const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  SHORTLISTED: "Shortlisted",
  INTERVIEW: "Interview",
  OFFERED: "Offered",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default async function AdminApplicationDetailPage({ params }: Context) {
  const current = await requirePermission("CAREER_VIEW");
  const { applicationId } = await params;

  const application = await getApplicationAdmin(applicationId);
  if (!application) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Careers", href: "/admin/careers" },
          { label: "Applications", href: `/admin/careers/${application.jobId}/applications` },
          { label: application.fullName },
        ]}
      />

      <AdminPageHeader
        title={application.fullName}
        description={`Application for ${application.jobTitle}`}
        action={
          <AdminButton href={`/admin/careers/${application.jobId}/applications`} variant="secondary" size="sm">
            Back to applications
          </AdminButton>
        }
      />

      {/* Applicant information */}
      <AdminCard title="Applicant information">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Full name</dt>
            <dd className="mt-1 text-sm text-ink">{application.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Email</dt>
            <dd className="mt-1 text-sm text-ink">
              <a href={`mailto:${application.email}`} className="hover:underline">{application.email}</a>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Phone</dt>
            <dd className="mt-1 text-sm text-ink">{application.phone || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Applied for</dt>
            <dd className="mt-1 text-sm text-ink">{application.jobTitle}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Application date</dt>
            <dd className="mt-1 text-sm text-ink">{formatDate(application.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Status</dt>
            <dd className="mt-1">
              <AdminBadge tone={STATUS_TONE[application.status] ?? "neutral"}>
                {STATUS_LABEL[application.status] ?? application.status}
              </AdminBadge>
            </dd>
          </div>
        </dl>
      </AdminCard>

      {/* Application status editor */}
      <AdminCard title="Application status">
        <ApplicationStatusEditor
          applicationId={application.id}
          currentStatus={application.status}
        />
      </AdminCard>

      {/* Cover letter */}
      {application.coverLetter && (
        <AdminCard title="Cover letter">
          <div className="prose prose-sm max-w-none text-ink-soft">
            {application.coverLetter.split("\n").map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </AdminCard>
      )}

      {/* CV */}
      {application.cv && (
        <AdminCard
          title="CV"
          description="Stored privately and accessed via a short-lived signed URL."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-ink-faint">
              {application.cv.mimeType || "document"}
              {application.cv.sizeBytes !== null &&
                ` · ${(application.cv.sizeBytes / 1024).toFixed(1)} KB`}
            </span>
            <CvDownloadButton
              mediaId={application.cv.id}
              filename={application.cv.originalFilename}
            />
          </div>
        </AdminCard>
      )}
    </div>
  );
}
