import type { Metadata } from "next";
import { resolveUnsubscribeToken } from "@/lib/newsletter/unsubscribe";
import { UnsubscribeNewsletterForm } from "@/components/newsletter/unsubscribe-newsletter-form";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Unsubscribe from the newsletter",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ token?: string | string[] } | undefined>;

type Verdict =
  | { kind: "ready"; token: string; note: string }
  | { kind: "info"; title: string; message: string };

function info(title: string, message: string): Verdict {
  return { kind: "info", title, message };
}

/**
 * Self-service opt-out landing. CRITICAL: GET only validates the token
 * read-only and renders the action page — no mutation. The unsubscribe
 * transition runs exclusively inside the Server Action (POST) so email clients
 * and link prefetchers can never unsubscribe anyone by loading the URL.
 * Resolution uses the shared `resolveUnsubscribeToken` (which understands both
 * subscriber-level and per-campaign recipient tokens), so a campaign email's
 * unsubscribe link renders this form exactly like a subscriber-link does.
 */
export default async function NewsletterUnsubscribePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params?.token) ? params.token[0] : params?.token;
  const token = raw?.trim() ?? "";

  let verdict: Verdict;
  if (!token) {
    verdict = info(
      "Checking your link",
      "This unsubscribe link could not be found. It may have expired or already been used. If you no longer wish to receive the newsletter, contact the firm and we will remove your address manually.",
    );
  } else {
    const resolved = await resolveUnsubscribeToken(token);
    if (!resolved) {
      verdict = info(
        "Checking your link",
        "This unsubscribe link is invalid or has expired. If you no longer wish to receive the newsletter, contact the firm and we will remove your address manually.",
      );
    } else if (resolved.status === "UNSUBSCRIBED") {
      verdict = info(
        "Already unsubscribed",
        "You're already unsubscribed from the newsletter. No further emails will be sent to you.",
      );
    } else {
      verdict = {
        kind: "ready",
        token,
        note: "Press the button below to stop receiving the Sure Path Attorneys newsletter.",
      };
    }
  }

  return (
    <Container size="narrow" className="py-[var(--spacing-section)]">
      <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-8 sm:p-12">
        <Overline noRule>Newsletter</Overline>
        <h1 className="mt-4 font-serif text-2xl text-navy-900 sm:text-3xl">
          {verdict.kind === "ready" ? "Unsubscribe" : verdict.title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
          {verdict.kind === "ready" ? verdict.note : verdict.message}
        </p>
        {verdict.kind === "ready" ? (
          <div className="mt-7">
            <UnsubscribeNewsletterForm token={verdict.token} />
          </div>
        ) : null}
      </div>
    </Container>
  );
}