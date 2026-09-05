import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getPracticeAreaBySlugForPreview } from "@/lib/admin/practice-areas";
import { AdminButton } from "@/components/admin/ui";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import type { Crumb } from "@/components/content/breadcrumb";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ slug: string }> };

export default async function AdminPracticeAreasPreviewPage({ params }: Context) {
  await requirePermission("PRACTICE_VIEW");
  const { slug } = await params;
  const area = await getPracticeAreaBySlugForPreview(slug);

  if (!area) notFound();

  const crumbs: Crumb[] = [
    { label: "Practice Areas", href: "/practice-areas" },
    { label: area.name },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 px-4 py-3">
        <p className="text-sm text-gold-700">
          Previewing <strong>{area.name}</strong> — current status:{" "}
          {area.status === "DRAFT" ? "Draft" : area.status === "ARCHIVED" ? "Archived" : "Published"}.
          {area.provisional ? " · flagged as provisional content" : ""}
        </p>
        <AdminButton href={`/admin/practice-areas/${area.id}`} variant="secondary" size="sm">
          Back to editor
        </AdminButton>
      </div>

      <div className="bg-paper ring-1 ring-line">
        <PageHeader
          overline="Practice Area"
          title={area.name}
          lead={area.summary}
          crumbs={crumbs}
        />

        <Container className="py-[var(--spacing-section)]">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="prose-editorial lg:col-span-7">
              <p className="lead">{area.description}</p>
              <h2 id="approach">Our approach</h2>
              <p>{area.approach}</p>
            </div>

            <div className="lg:col-span-5">
              <div className="border border-line bg-sand p-8">
                <Overline>Services within this area</Overline>
                <ul className="mt-6 flex flex-col gap-3">
                  {area.services.map((service) => (
                    <li
                      key={service}
                      className="flex items-baseline gap-3 text-[0.9375rem] text-navy-900"
                    >
                      <span aria-hidden="true" className="h-px w-5 shrink-0 translate-y-[-3px] bg-gold-500" />
                      {service}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Button href="/contact" variant="outline" className="w-full">
                  Discuss this area with us
                </Button>
              </div>
            </div>
          </div>
        </Container>
      </div>
    </div>
  );
}