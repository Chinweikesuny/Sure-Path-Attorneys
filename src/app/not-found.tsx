import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

/**
 * Accessible 404 page. Retains the public shell (header/footer render via the
 * root layout) with a clear, on-brand editorial treatment.
 */
export default function NotFound() {
  return (
    <Section tone="paper" size="default">
      <Container>
        <div className="flex flex-col gap-6">
          <p className="overline text-gold-600">Error 404</p>
          <h1 className="h1 text-navy-900">This page could not be found.</h1>
          <p className="lead max-w-xl">
            The address you followed may be outdated, or the page may have moved.
            Use the navigation above or return to the home page to continue.
          </p>
          <div className="mt-4">
            <Button href="/" variant="solid">
              Return home
            </Button>
          </div>
        </div>
      </Container>
    </Section>
  );
}
