import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { buildMetadata } from "@/lib/seo";
import { getPublishedJobs } from "@/lib/queries/careers";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Careers",
  description:
    "Join Sure Path Attorneys. Explore opportunities to build a career in commercial law in Nigeria.",
  path: "/careers",
});

const TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
};

export default async function CareersPage() {
  const jobs = await getPublishedJobs();

  return (
    <div>
      <PageHeader
        overline="Careers"
        title="Build a career in commercial law."
        lead="We are invested in developing the next generation of lawyers and legal professionals. Explore current opportunities below."
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Overline>Why join</Overline>
            <h2 className="h1 mt-4 text-navy-900">A place to grow.</h2>
            <p className="mt-5 text-[0.9375rem] text-ink-soft">
              We offer meaningful work, close mentorship and exposure to the
              matters that shape Nigerian commerce. Specific benefits and
              terms will be confirmed by the firm.
            </p>
          </div>

          <div className="lg:col-span-8">
            <Overline>Open positions</Overline>
            {jobs.length === 0 ? (
              <p className="mt-6 text-[0.9375rem] text-ink-soft">
                There are no open positions at this time. Please check back
                later for new opportunities.
              </p>
            ) : (
              <ul className="mt-6 flex flex-col border-t border-line">
                {jobs.map((job) => (
                  <li
                    key={job.slug}
                    className="flex flex-col gap-3 border-b border-line py-7 sm:flex-row sm:items-baseline sm:justify-between"
                  >
                    <div>
                      <a
                        href={`/careers/${job.slug}`}
                        className="h3 text-navy-900 transition-colors hover:text-gold-600"
                      >
                        {job.title}
                      </a>
                      <p className="mt-2 text-small text-ink-faint">
                        {job.department && `${job.department} · `}
                        {job.location && `${job.location} · `}
                        {TYPE_LABEL[job.type] ?? job.type}
                      </p>
                    </div>
                    <a
                      href={`/careers/${job.slug}`}
                      className="shrink-0 text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-gold-600 hover:text-gold-500"
                    >
                      View role →
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
