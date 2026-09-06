import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo";
import { organizationJsonLd } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";

export const metadata = buildMetadata({
  title: "About the Firm",
  description:
    "Sure Path Attorneys is a full-service Nigerian law firm pairing rigorous legal analysis with clear commercial judgment. Learn about the firm's approach and values.",
  path: "/about",
});

const values = [
  {
    title: "Precision",
    body: "Detail is where legal outcomes are decided. We hold ourselves to an exacting standard.",
  },
  {
    title: "Commercial judgment",
    body: "Legal advice is only valuable when it serves the client's underlying objective.",
  },
  {
    title: "Discretion",
    body: "We handle our clients' affairs with the confidentiality and care they expect.",
  },
  {
    title: "Responsiveness",
    body: "Matters move quickly; we keep our clients informed and never leave them guessing.",
  },
];

export default function AboutPage() {
  return (
    <div>
      <JsonLdScript data={organizationJsonLd()} />
      <PageHeader
        overline="About"
        title="A legal practice built for clear, confident progress."
        lead="Sure Path Attorneys is a Nigerian law firm founded on the belief that the most valuable legal advice is precise, honest and designed around a clear path forward."
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Overline>Our approach</Overline>
          </div>
          <div className="prose-editorial lg:col-span-8">
            <p className="lead">
              We are a full-service practice advising across commercial
              transactions, dispute resolution and regulatory matters. Our
              work is grounded in technical rigour and a working understanding
              of how Nigerian enterprises actually operate.
            </p>
            <p>
              The firm&rsquo;s lawyers combine a deep command of the law with
              commercial instinct. We do not simply describe the legal
              position — we explain what it means for the client&rsquo;s objective,
              and the most efficient route to a sound result. This is what we
              mean by a clear path forward.
            </p>
            <p>
              Detailed information on the firm&rsquo;s history, credentials and
              leadership is being prepared and will be published here as the
              website is completed.
            </p>
          </div>
        </div>
      </Container>

      <section className="bg-sand">
        <Container className="py-[var(--spacing-section)]">
          <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <Overline>Values</Overline>
              <h2 className="h1 mt-6 text-navy-900">What we stand for.</h2>
            </div>
          </div>
          <div className="grid gap-x-8 gap-y-12 md:grid-cols-2">
            {values.map((value, index) => (
              <div key={value.title} className="border-t border-line pt-6">
                <span aria-hidden="true" className="overline text-gold-600">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="h3 mt-4 text-navy-900">{value.title}</h3>
                <p className="mt-3 max-w-md text-[0.9375rem] text-ink-soft">{value.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <Container className="py-[var(--spacing-section)]">
        <div className="border border-line bg-sand p-10 lg:p-14">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <h2 className="h2 text-navy-900">Work with us.</h2>
              <p className="mt-4 max-w-xl text-[0.9375rem] text-ink-soft">
                Whether you are structuring a transaction, facing a dispute or
                navigating a regulatory question, we would be glad to discuss
                how we can help.
              </p>
            </div>
            <div className="lg:col-span-4 lg:justify-self-end">
              <Button href="/contact" variant="solid" size="lg" className="w-full sm:w-auto">
                Get in touch
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
