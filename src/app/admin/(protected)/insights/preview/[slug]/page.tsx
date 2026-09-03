import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getArticleBySlugForPreview } from "@/lib/admin/insights";
import { AdminButton } from "@/components/admin/ui";
import { ArticleMarkdown } from "@/components/content/article-markdown";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ slug: string }> };

export default async function AdminInsightsPreviewPage({ params }: Context) {
  await requirePermission("INSIGHT_VIEW");
  const { slug } = await params;
  const article = await getArticleBySlugForPreview(slug);

  if (!article) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 px-4 py-3">
        <p className="text-sm text-gold-700">
          Previewing <strong>{article.title}</strong> — current status:{" "}
          {article.status === "DRAFT" ? "Draft" : article.status === "ARCHIVED" ? "Archived" : "Published"}.
        </p>
        <AdminButton href={`/admin/insights/${article.id}`} variant="secondary" size="sm">
          Back to editor
        </AdminButton>
      </div>

      <article className="bg-paper p-6 ring-1 ring-line sm:p-10">
        <div className="border-b border-line pb-6">
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            <span className="overline text-gold-600">{article.category.name}</span>
            <span aria-hidden="true">·</span>
            <span>{article.author.name}</span>
          </div>
          <h1 className="h1 mt-2 text-navy-900">{article.title}</h1>
          {article.excerpt && <p className="mt-3 text-lg text-ink-soft">{article.excerpt}</p>}
        </div>
        <div className="mt-8">
          <ArticleMarkdown source={article.body} />
        </div>
      </article>
    </div>
  );
}