import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Breadcrumb, type Crumb } from "@/components/content/breadcrumb";
import { buildMetadata } from "@/lib/seo";
import { ArticleMarkdown } from "@/components/content/article-markdown";
import { getPublishedReport, getPublishedReports } from "@/lib/queries/reports";
import { ReportDownloadForm } from "@/components/public/report-download-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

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
  const { slug } = await params;
  const report = await getPublishedReport(slug);
  if (!report) return {};
  return buildMetadata({
    title: report.seoTitle ?? report.title,
    description: report.seoDescription ?? report.summary,
    path: `/reports/${report.slug}`,
    type: "article",
    publishedTime: report.publishedAt ? report.publishedAt.toISOString() : undefined,
    modifiedTime: report.updatedAt ? report.updatedAt.toISOString() : undefined,
    authors: report.author ? [report.author.name] : undefined,
    ogImage: report.coverUrl,
  });
}

export default async function ReportPage({ params }: Props) {
  const { slug } = await params;
  const report = await getPublishedReport(slug);
  if (!report) notFound();

  const [others] = await Promise.all([getPublishedReports()]);
  const publishedIssues = others.filter((r) => r.id !== report.id);

  const crumbs: Crumb[] = [
    { label: "Reports", href: "/reports" },
    { label: report.issueLabel },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: report.title,
    description: report.summary,
    datePublished: report.publishedAt ? report.publishedAt.toISOString() : undefined,
    dateModified: report.updatedAt ? report.updatedAt.toISOString() : undefined,
    ...(report.author
      ? { author: { "@type": "Person", name: report.author.name, jobTitle: report.author.position } }
      : {}),
    ...(report.coverUrl ? { image: report.coverUrl } : {}),
    publisher: {
      "@type": "Organization",
      name: "Sure Path Attorneys",
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `/reports/${report.slug}`,
    },
  };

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
        <Breadcrumb items={[{ label: "Home", href: "/" }, ...crumbs]} className="mb-8" />

        <article className="mx-auto max-w-3xl">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
              <span className="overline text-gold-600">Monthly Insight Report</span>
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
              {report.author && (
                <p className="text-sm text-ink-faint">
                  {report.author.name}
                  {report.author.position && report.author.position !== report.author.name
                    ? ` · ${report.author.position}`
                    : ""}
                </p>
              )}
            </div>
          </header>

          {report.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={report.coverUrl}
              alt={report.title}
              className="mt-8 aspect-[4/5] w-full rounded-[var(--radius-blob)] object-cover sm:aspect-[16/9]"
            />
          )}

          <div className="mt-12">
            <ArticleMarkdown source={report.body} />
          </div>

          {/* PDF block — premium gated or public direct link */}
          {(report.hasPdfMedia || report.pdfUrl) && (
            <div className="mt-12 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
              <h2 className="h4 text-navy-900">PDF edition</h2>
              {report.isPremium ? (
                <ReportDownloadForm slug={report.slug} />
              ) : (
                <>
                  <p className="mt-2 max-w-xl text-[0.9375rem] text-ink-soft">
                    Read or download a printable PDF edition of this report.
                  </p>
                  {report.pdfUrl && (
                    <a
                      href={report.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-5 inline-flex items-center gap-2 rounded-[var(--radius-blob)] border border-navy-800 bg-navy-800 px-5 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-navy-900"
                    >
                      {report.pdfLabel ?? "Download PDF"}
                    </a>
                  )}
                </>
              )}
            </div>
          )}
        </article>

        {publishedIssues.length > 0 && (
          <nav aria-label="Other report editions" className="mx-auto mt-20 max-w-3xl border-t border-line pt-12">
            <h2 className="overline text-gold-600">Other editions</h2>
            <ul className="mt-6 flex flex-col border-t border-line">
              {publishedIssues.map((issue) => (
                <li key={issue.slug} className="border-b border-line py-5">
                  <a
                    href={`/reports/${issue.slug}`}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <span className="h4 text-navy-900 hover:text-gold-600">{issue.issueLabel}</span>
                    <span className="text-small text-ink-faint">{issue.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </Container>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </div>
  );
}