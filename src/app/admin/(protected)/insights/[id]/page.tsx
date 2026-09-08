import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import {
  getArticleAdmin,
  getAuthorsForSelect,
  getCategoriesForSelect,
  getTagsForSelect,
} from "@/lib/admin/insights";
import { getPickerItem } from "@/lib/admin/media-picker";
import type { ArticleDraft } from "@/lib/admin/article-form";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { ArticleEditor } from "@/components/admin/insights/article-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(article: NonNullable<Awaited<ReturnType<typeof getArticleAdmin>>>): ArticleDraft {
  return {
    id: article.id,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    body: article.body,
    authorId: article.authorId,
    categoryId: article.categoryId,
    tagIds: article.tags.map((t) => t.id),
    status: article.status,
    coverUrl: article.coverUrl,
    coverMediaId: article.coverMediaId,
    coverImageMode: "preserve",
    coverAlt: article.coverAlt,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
  };
}

export default async function AdminInsightsEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("INSIGHT_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const [article, authors, categories, tags] = await Promise.all([
    getArticleAdmin(id),
    getAuthorsForSelect(),
    getCategoriesForSelect(),
    getTagsForSelect(),
  ]);

  if (!article) notFound();

  const cover = article.coverMediaId ? await getPickerItem(article.coverMediaId) : null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Insights", href: "/admin/insights" },
          { label: article.title || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={article.title || "Untitled"}
        description="Edit this insight. Changes are only reflected on the public site when the status is Published."
        action={
          <AdminButton href="/admin/insights" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Insight created.{" "}
          {article.status === "DRAFT"
            ? "It is saved as a draft and can be published now."
            : "It is live on the public site."}
        </div>
      )}

      <div className="flex items-center gap-2">
        <AdminBadge
          tone={article.status === "PUBLISHED" ? "success" : article.status === "DRAFT" ? "neutral" : "warning"}
        >
          {article.status === "PUBLISHED"
            ? "Published"
            : article.status === "DRAFT"
              ? "Draft"
              : "Archived"}
        </AdminBadge>
        <AdminButton size="sm" variant="ghost" href={`/admin/insights/preview/${article.slug}`} target="_blank" rel="noopener">
          Preview
        </AdminButton>
      </div>

      <AdminCard className="p-5 sm:p-8">
        <ArticleEditor
          mode="edit"
          initial={toDraft(article)}
          initialCover={cover}
          authorOptions={authors}
          categoryOptions={categories}
          tagOptions={tags}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}