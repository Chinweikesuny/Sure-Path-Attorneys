"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

/**
 * Global error boundary (client component, as required by Next.js). Renders a
 * calm, on-brand message rather than a stack trace. A client-side error hash
 * is reported to the console for diagnostics.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors");
  const commonT = useTranslations("common");

  useEffect(() => {
    console.error("Unhandled application error:", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-24 text-center"
    >
      <p className="overline text-gold-600">{t("errorOverline")}</p>
      <h2 className="h2 mt-6 text-navy-900">{t("errorHeading")}</h2>
      <button
        type="button"
        onClick={reset}
        className="mt-8 inline-flex items-center rounded-[2px] bg-navy-800 px-6 py-3 text-[0.9375rem] font-medium text-paper transition-colors hover:bg-navy-700"
      >
        {commonT("tryAgain")}
      </button>
    </div>
  );
}
