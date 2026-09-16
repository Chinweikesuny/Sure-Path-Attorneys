import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { resolveUnsubscribeToken } from "@/lib/newsletter/unsubscribe";
import { UnsubscribeNewsletterForm } from "@/components/newsletter/unsubscribe-newsletter-form";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { buildLocalizedMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: SearchParams;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("newsletterUnsubscribeTitle"),
    path: "/newsletter/unsubscribe",
    locale,
    noindex: true,
  });
}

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
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "newsletter.unsubscribe" });

  const query = await searchParams;
  const raw = Array.isArray(query?.token) ? query.token[0] : query?.token;
  const token = raw?.trim() ?? "";

  let verdict: Verdict;
  if (!token) {
    verdict = info(t("checking"), t("notFoundBody"));
  } else {
    const resolved = await resolveUnsubscribeToken(token);
    if (!resolved) {
      verdict = info(t("checking"), t("invalidBody"));
    } else if (resolved.status === "UNSUBSCRIBED") {
      verdict = info(t("alreadyTitle"), t("alreadyBody"));
    } else {
      verdict = {
        kind: "ready",
        token,
        note: t("readyNote"),
      };
    }
  }

  return (
    <Container size="narrow" className="py-[var(--spacing-section)]">
      <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-8 sm:p-12">
        <Overline noRule>{t("overline")}</Overline>
        <h1 className="mt-4 font-serif text-2xl text-navy-900 sm:text-3xl">
          {verdict.kind === "ready" ? t("heading") : verdict.title}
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