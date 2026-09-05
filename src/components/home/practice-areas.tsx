import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { PracticeAreaList } from "@/components/content/practice-area-list";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

/**
 * Homepage practice-area index. Uses the shared editorial list (numbered,
 * large typographic names, fine dividers) rather than a grid of identical
 * cards.
 */
export async function PracticeAreas() {
  const areas = await getPublishedPracticeAreas();

  return (
    <section>
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>Practice Areas</Overline>
            <h2 className="h1 mt-6 text-navy-900">
              The disciplines we advise across.
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              A breadth of commercial practice, delivered with a consistent,
              disciplined approach.
            </p>
          </div>
        </div>

        <PracticeAreaList areas={areas} />

        <div className="mt-12">
          <Button href="/practice-areas" variant="ghost">
            View all practice areas →
          </Button>
        </div>
      </Container>
    </section>
  );
}
