import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { hashNewsletterToken, isTokenExpired } from "@/lib/newsletter/tokens";
import { ConfirmNewsletterForm } from "@/components/newsletter/confirm-newsletter-form";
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
    title: t("newsletterConfirmTitle"),
    path: "/newsletter/confirm",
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
 * Double opt-in landing. GET performs a READ-ONLY token check so the page can
 * show the right framing; the actual PENDING → SUBSCRIBED transition happens in
 * the confirm Server Action (POST), never as a GET side effect.
 */
export default async function NewsletterConfirmPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "newsletter.confirm" });

  const query = await searchParams;
  const raw = Array.isArray(query?.token) ? query.token[0] : query?.token;
  const token = raw?.trim() ?? "";

  let verdict: Verdict;
  if (!token) {
    verdict = info(t("checking"), t("missingToken"));
  } else {
    const row = await db.subscriber.findFirst({
      where: { confirmTokenHash: hashNewsletterToken(token) },
      select: { status: true, confirmTokenExpiresAt: true },
    });
    if (!row) {
      verdict = info(t("checking"), t("invalidToken"));
    } else if (isTokenExpired(row.confirmTokenExpiresAt)) {
      verdict = info(t("expiredTitle"), t("expiredBody"));
    } else if (row.status === "SUBSCRIBED") {
      verdict = info(t("alreadyConfirmedTitle"), t("alreadyConfirmedBody"));
    } else if (row.status === "UNSUBSCRIBED") {
      verdict = info(t("unsubscribedTitle"), t("unsubscribedBody"));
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
            <ConfirmNewsletterForm token={verdict.token} />
          </div>
        ) : null}
      </div>
    </Container>
  );
}