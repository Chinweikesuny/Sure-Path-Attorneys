import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import type { Crumb } from "@/components/content/breadcrumb";
import { buildMetadata } from "@/lib/seo";
import { jobs, getJob } from "@/content/careers";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return jobs.map((job) => ({ slug: job.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const job = getJob(slug);
  if (!job) return {};
  return buildMetadata({
    title: job.title,
    description: job.summary,
    path: `/careers/${job.slug}`,
  });
}

function List({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <Overline>{label}</Overline>
      <ul className="mt-5 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item} className="flex items-baseline gap-3 text-[0.9375rem] text-ink-soft">
            <span aria-hidden="true" className="h-px w-5 shrink-0 translate-y-[-3px] bg-gold-500" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function JobPage({ params }: Props) {
  const { slug } = await params;
  const job = getJob(slug);
  if (!job) notFound();

  const crumbs: Crumb[] = [
    { label: "Careers", href: "/careers" },
    { label: job.title },
  ];

  return (
    <div>
      <PageHeader
        overline={job.department}
        title={job.title}
        lead={job.summary}
        crumbs={crumbs}
      >
        <p className="text-small text-ink-faint">
          {job.type} · {job.location} · {job.experience}
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="flex flex-col gap-12 lg:col-span-8">
            <List label="Responsibilities" items={job.responsibilities} />
            <List label="Requirements" items={job.requirements} />
          </div>

          <div className="lg:col-span-4">
            <div className="border border-line bg-sand p-8">
              <Overline>How to apply</Overline>
              <p className="mt-4 text-[0.9375rem] text-ink-soft">
                This role is an illustrative placeholder, not a live opening.
                Application instructions will be published here once the firm
                confirms the vacancy.
              </p>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
