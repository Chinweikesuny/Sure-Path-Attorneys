import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";

export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <Container className="py-[clamp(3rem,7vw,5.5rem)]">
      <div aria-busy="true" role="status" className="mx-auto max-w-3xl">
        <div className="h-4 w-48 animate-pulse rounded bg-line" />
        <div className="mt-6 h-10 w-3/4 animate-pulse rounded bg-line" />
        <div className="mt-10 aspect-[16/9] w-full animate-pulse rounded-[var(--radius-blob)] bg-line/60" />
        <div className="mt-10 space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-line/70" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-line/70" />
          <div className="h-3 w-10/12 animate-pulse rounded bg-line/70" />
        </div>
        <span className="sr-only">{t("loading")}</span>
      </div>
    </Container>
  );
}