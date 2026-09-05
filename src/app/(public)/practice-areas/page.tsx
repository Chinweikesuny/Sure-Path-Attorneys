import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import { PracticeAreaList } from "@/components/content/practice-area-list";
import { buildMetadata } from "@/lib/seo";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export const metadata = buildMetadata({
  title: "Practice Areas",
  description:
    "Sure Path Attorneys advises across corporate and commercial, dispute resolution, energy, real estate, technology, banking and finance, intellectual property and regulatory matters.",
  path: "/practice-areas",
});

export const dynamic = "force-dynamic";

export default async function PracticeAreasPage() {
  const areas = await getPublishedPracticeAreas();

  return (
    <div>
      <PageHeader
        overline="Practice Areas"
        title="The disciplines we advise across."
        lead="A breadth of commercial practice delivered with a consistent, disciplined approach. Practice areas are provisional and will be confirmed by the firm."
      >
        <p className="text-small text-ink-faint">
          Detailed information on each area is provided on its page.
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <PracticeAreaList areas={areas} />

        <div className="mt-16 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
          <h2 className="h3 text-navy-900">Need to discuss a matter?</h2>
          <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
            If you are unsure which practice area applies to your situation,
            we would be glad to point you in the right direction.
          </p>
          <div className="mt-6">
            <Button href="/contact" variant="solid">
              Contact us
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
