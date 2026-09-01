import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";

/**
 * Homepage hero. An asymmetric editorial composition: large serif statement on
 * the left with a restrained navy typographic panel on the right. Uses no stock
 * photography — the visual identity is carried by type, space and fine gold
 * rules, so the design is not dependent on any single image.
 */
export function Hero() {
  return (
    <Container className="pt-[clamp(4rem,9vw,7rem)] pb-[var(--spacing-section)]">
      <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <Overline>Sure Path Attorneys — Nigeria</Overline>
          <h1 className="h-display mt-8 text-navy-900">
            Strategic legal counsel for a changing world.
          </h1>
          <p className="lead mt-8 max-w-xl">
            A full-service Nigerian law firm built on precision, discretion and
            commercial judgment. We help clients navigate complex legal terrain
            with clarity and confidence.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Button href="/practice-areas" variant="solid" size="md">
              Explore Our Practice
            </Button>
            <Button href="/our-people" variant="outline" size="md">
              Meet Our People
            </Button>
          </div>
        </div>

        {/* Visual panel */}
        <div className="lg:col-span-5">
          <div className="relative flex aspect-[4/5] flex-col justify-end overflow-hidden bg-navy-800 p-8">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px bg-gold-500/60"
            />
            <span
              aria-hidden="true"
              className="font-serif text-[8rem] leading-none text-gold-300/10"
            >
              SP
            </span>
            <p className="mt-auto max-w-[24ch] font-serif text-2xl leading-snug text-paper">
              Precision. Discretion. Commercial judgment.
            </p>
            <p className="mt-4 max-w-[24ch] text-small text-paper/60">
              Legal advice shaped around the outcome our clients need.
            </p>
          </div>
        </div>
      </div>
    </Container>
  );
}
