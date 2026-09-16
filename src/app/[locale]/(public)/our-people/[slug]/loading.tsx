import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";

export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <Container className="py-[var(--spacing-section)]">
      <div aria-busy="true" role="status" className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="aspect-[3/4] w-full animate-pulse rounded bg-line/60" />
        </div>
        <div className="space-y-4 lg:col-span-8">
          <div className="h-4 w-40 animate-pulse rounded bg-line" />
          <div className="h-9 w-1/2 animate-pulse rounded bg-line" />
          <div className="h-4 w-10/12 animate-pulse rounded bg-line/70" />
          <div className="h-3 w-full animate-pulse rounded bg-line/70" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-line/70" />
        </div>
        <span className="sr-only">{t("loading")}</span>
      </div>
    </Container>
  );
}