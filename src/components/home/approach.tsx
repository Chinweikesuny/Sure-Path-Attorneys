import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

const pillars = [
  {
    title: "Precision",
    body: "We get the detail right because, in the law, detail is where outcomes are decided.",
  },
  {
    title: "Responsiveness",
    body: "Matters move quickly; our clients are never left wondering where things stand.",
  },
  {
    title: "Commercial understanding",
    body: "We advise on the law with an eye to what it means for the business behind it.",
  },
  {
    title: "Confidentiality",
    body: "Trust is the foundation of the lawyer–client relationship. We protect it as a matter of course.",
  },
  {
    title: "Strategic thinking",
    body: "We look beyond the immediate question to the position that protects the client over time.",
  },
];

/**
 * Approach / philosophy section. Presented as a disciplined editorial
 * composition — a large opening statement followed by a numbered column of
 * principles — rather than a grid of feature cards.
 */
export function Approach() {
  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Overline onDark>Approach</Overline>
            <h2 className="h1 mt-6 text-paper">
              How we practise.
            </h2>
            <p className="lead mt-6 text-paper/70">
              Our approach is simple to describe and demanding to deliver: know
              the law, understand the client&rsquo;s objective, and pursue the most
              efficient path to a sound result.
            </p>
            <div className="mt-10 hidden h-px w-full bg-[var(--color-line-on-dark)] lg:block" aria-hidden="true" />
          </div>

          <div className="lg:col-span-7">
            <ul className="flex flex-col">
              {pillars.map((pillar, index) => (
                <li
                  key={pillar.title}
                  className="flex gap-6 border-t border-[var(--color-line-on-dark)] py-6 first:border-t-0 sm:gap-10"
                >
                  <span aria-hidden="true" className="overline shrink-0 text-gold-300">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="h4 text-paper">{pillar.title}</h3>
                    <p className="mt-2 max-w-lg text-[0.9375rem] leading-relaxed text-paper/65">
                      {pillar.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
