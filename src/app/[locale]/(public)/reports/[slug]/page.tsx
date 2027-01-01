import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Breadcrumb, type Crumb } from "@/components/content/breadcrumb";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { reportJsonLd } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { ArticleMarkdown } from "@/components/content/article-markdown";
import { ReportCover } from "@/components/content/report-cover";
import { ReportEditionRow } from "@/components/content/report-edition-row";
import { getPublishedReport, getPublishedReports } from "@/lib/queries/reports";
import { ReportDownloadForm } from "@/components/public/report-download-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; locale: string }> };

function formatDate(date: Date | string | null): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const report = await getPublishedReport(slug);
  if (!report) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: report.seoTitle ?? report.title,
    description: report.seoDescription ?? report.summary,
    path: `/reports/${report.slug}`,
    type: "article",
    publishedTime: report.publishedAt ? report.publishedAt.toISOString() : undefined,
    modifiedTime: report.updatedAt ? report.updatedAt.toISOString() : undefined,
    authors: report.author ? [report.author.name] : ["Sure Path Attorneys"],
    ogImage: report.coverUrl,
    locale,
  });
}

export default async function ReportPage({ params }: Props) {
  const { slug, locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.detail" });
  const tCommon = await getTranslations({ locale, namespace: "common" });
  const report = await getPublishedReport(slug);
  if (!report) notFound();

  const [others] = await Promise.all([getPublishedReports()]);
  const publishedIssues = others.filter((r) => r.id !== report.id);

  const crumbs: Crumb[] = [
    { label: t("reportBreadcrumb"), href: "/reports" },
    { label: report.issueLabel },
  ];

  const jsonLd = reportJsonLd(
    report.slug,
    {
      title: report.title,
      description: report.summary,
      image: report.coverUrl,
      authorName: report.author?.name ?? "",
      datePublished: report.publishedAt ? report.publishedAt.toISOString() : undefined,
      dateModified: report.updatedAt ? report.updatedAt.toISOString() : undefined,
    },
    locale,
  );

  const editionHeading = [
    report.issueNumber ? `Issue ${report.issueNumber}` : null,
    report.issueLabel,
    report.issueDate ? formatDate(report.issueDate) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      <Container className="pt-[clamp(3rem,7vw,5.5rem)] pb-[var(--spacing-section)]">
        <Breadcrumb items={[{ label: tCommon("breadcrumbHome"), href: "/" }, ...crumbs]} className="mb-8" />

        <article className="mx-auto max-w-3xl">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
              <span className="overline text-gold-600">{t("overline")}</span>
              <span aria-hidden="true">·</span>
              <span>{editionHeading}</span>
              {report.publishedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <time dateTime={report.publishedAt.toISOString()}>
                    {formatDate(report.publishedAt)}
                  </time>
                </>
              )}
            </div>
            <h1 className="h1 mt-5 text-navy-900">{report.title}</h1>
            <div className="mt-5 space-y-2 text-[0.9375rem] text-ink-soft">
              <p>{report.summary}</p>
              <p className="text-sm text-ink-faint">
                {report.author
                  ? report.author.name +
                    (report.author.position && report.author.position !== report.author.name
                      ? ` · ${report.author.position}`
                      : "")
                  : tCommon("surePathAttorneys")}
              </p>
            </div>
          </header>

          {report.coverUrl && (
            <ReportCover
              hero
              imageUrl={report.coverUrl}
              imageAlt={report.title}
              className="mt-8"
            />
          )}

          <div className="mt-12">
            <ArticleMarkdown source={report.body} />
          </div>

          {/* PDF block — premium gated or public direct link */}
          {(report.hasPdfMedia || report.pdfUrl) && (
            <div className="mt-12 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
              <h2 className="h4 text-navy-900">{t("pdfHeading")}</h2>
              {report.isPremium ? (
                <ReportDownloadForm slug={report.slug} />
              ) : report.pdfUrl ? (
                <>
                  <p className="mt-2 max-w-xl text-[0.9375rem] text-ink-soft">
                    {t("pdfBody")}
                  </p>
                  <a
                    href={report.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex items-center gap-2 rounded-[var(--radius-blob)] border border-navy-800 bg-navy-800 px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-navy-900"
                  >
                    {report.pdfLabel ?? t("downloadPdf")}
                  </a>
                </>
              ) : (
                <p className="mt-2 text-[0.9375rem] text-ink-soft">
                  {t("pdfComingSoon")}
                </p>
              )}
            </div>
          )}
        </article>

        {publishedIssues.length > 0 && (
          <nav aria-label={t("otherEditionsAria")} className="mx-auto mt-20 max-w-3xl border-t border-line pt-12">
            <h2 className="overline text-gold-600">{t("otherEditions")}</h2>
            <ul className="mt-6 flex flex-col border-t border-line">
              {publishedIssues.map((issue) => (
                <ReportEditionRow
                  key={issue.slug}
                  title={issue.title}
                  issue={issue}
                  href={`/reports/${issue.slug}`}
                />
              ))}
            </ul>
          </nav>
        )}
      </Container>

      <JsonLdScript data={jsonLd} />
    </div>
  );
}