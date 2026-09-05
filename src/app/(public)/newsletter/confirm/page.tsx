import type { Metadata } from "next";
import { db } from "@/lib/db";
import { hashNewsletterToken, isTokenExpired } from "@/lib/newsletter/tokens";
import { ConfirmNewsletterForm } from "@/components/newsletter/confirm-newsletter-form";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirm your subscription",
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
 * Double opt-in landing. GET performs a READ-ONLY token check so the page can
 * show the right framing; the actual PENDING → SUBSCRIBED transition happens in
 * the confirm Server Action (POST), never as a GET side effect.
 */
export default async function NewsletterConfirmPage({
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
      "This confirmation link could not be found. It may have expired or already been used. If you would still like to subscribe, use the newsletter form in the page footer.",
    );
  } else {
    const row = await db.subscriber.findFirst({
      where: { confirmTokenHash: hashNewsletterToken(token) },
      select: { status: true, confirmTokenExpiresAt: true },
    });
    if (!row) {
      verdict = info(
        "Checking your link",
        "This confirmation link is invalid or has already been used. If you would still like to subscribe, use the newsletter form in the page footer.",
      );
    } else if (isTokenExpired(row.confirmTokenExpiresAt)) {
      verdict = info(
        "This link has expired",
        "This confirmation link is over seven days old. Please subscribe again to receive a fresh confirmation email.",
      );
    } else if (row.status === "SUBSCRIBED") {
      verdict = info(
        "Already confirmed",
        "You're already confirmed — thank you for subscribing to the newsletter.",
      );
    } else if (row.status === "UNSUBSCRIBED") {
      verdict = info(
        "Subscription cancelled",
        "This subscription was cancelled. Use the newsletter form in the page footer to subscribe again if you'd like.",
      );
    } else {
      verdict = {
        kind: "ready",
        token,
        note: "One last step — press the button below to confirm that you would like to receive the newsletter.",
      };
    }
  }

  return (
    <Container size="narrow" className="py-[var(--spacing-section)]">
      <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-8 sm:p-12">
        <Overline noRule>Newsletter</Overline>
        <h1 className="mt-4 font-serif text-2xl text-navy-900 sm:text-3xl">
          {verdict.kind === "ready" ? "Confirm your subscription" : verdict.title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
          {verdict.kind === "ready" ? verdict.note : verdict.message}
        </p>
        {verdict.kind === "ready" ? (
          <div className="mt-7">
            <ConfirmNewsletterForm token={verdict.token} />
          </div>
        ) : null}
      </div>
    </Container>
  );
}