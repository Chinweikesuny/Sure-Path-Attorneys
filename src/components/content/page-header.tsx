import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Breadcrumb, type Crumb } from "./breadcrumb";

type PageHeaderProps = {
  overline: string;
  title: ReactNode;
  lead?: ReactNode;
  crumbs?: Crumb[];
  children?: ReactNode;
};

/**
 * Shared editorial page header for all inner pages. Establishes a consistent
 * overline → heading → lead rhythm, optional breadcrumb, and optional action
 * area, so pages don't duplicate header markup.
 */
export async function PageHeader({
  overline,
  title,
  lead,
  crumbs,
  children,
}: PageHeaderProps) {
  const t = await getTranslations("common");
  return (
    <div className="border-b border-line bg-sand">
      <Container className="pt-[clamp(3.5rem,8vw,6rem)] pb-[clamp(2.5rem,5vw,4rem)]">
        {crumbs ? <Breadcrumb items={[{ label: t("breadcrumbHome"), href: "/" }, ...crumbs]} className="mb-8" /> : null}
        <div className="max-w-3xl">
          <Overline>{overline}</Overline>
          <h1 className="h1 mt-6 text-navy-900">{title}</h1>
          {lead ? <p className="lead mt-6 max-w-2xl">{lead}</p> : null}
          {children ? <div className="mt-8">{children}</div> : null}
        </div>
      </Container>
    </div>
  );
}