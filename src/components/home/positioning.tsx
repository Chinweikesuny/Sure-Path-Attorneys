import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

/**
 * Firm positioning statement. An editorial statement in large serif type with
 * a fine gold rule — establishes what the firm represents without a grid of
 * feature cards or unsupported statistics.
 */
export function Positioning() {
  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <Overline>Who we are</Overline>
          </div>
          <div className="lg:col-span-9">
            <p className="h2 leading-[1.3] text-navy-900">
              Sure Path Attorneys is a Nigerian legal practice that pairs
              rigorous technical analysis with a{" "}
              <em className="text-gold-600">commercial instinct</em> — advising
              on the matters that shape how businesses are formed, governed,
              financed and defended.
            </p>
            <div className="mt-8 flex items-center gap-6" aria-hidden="true">
              <span className="gold-rule" />
              <span className="text-small uppercase tracking-[0.18em] text-ink-faint">
                Approach
              </span>
            </div>
            <p className="mt-6 max-w-3xl text-ink-soft">
              We believe the most valuable legal advice is precise, honest and
              designed around a clear path forward. Our lawyers combine
              technical depth with a working understanding of the commercial
              realities our clients face.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
