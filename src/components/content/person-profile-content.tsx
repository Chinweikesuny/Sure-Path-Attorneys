import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ArticleMarkdown } from "@/components/content/article-markdown";

/**
 * Shared rendering of a team member's editable profile. Used both by the
 * public `/our-people/[slug]` page and the guarded admin preview so the two
 * always agree.
 *
 * The full biography is authored as Markdown and rendered through the same
 * sanitized pipeline as article bodies; `shortBio` stays plain text (it feeds
 * the page lead and SEO description).
 */

export type PersonProfileContentProps = {
  name: string;
  shortBio: string;
  bio: string;
  education: string[];
  qualifications: string[];
  memberships: string[];
  publications: string[];
  barAdmissions: string[];
  languages: string[];
  practiceAreas: { slug: string; name: string }[];
  /**
   * When true, renders the credentials sections (education, qualifications,
   * memberships, publications, bar admissions, languages) that are edited in
   * the admin CMS but hidden on the public site.
   */
  showCredentials?: boolean;
};

function Section({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="border-t border-line pt-6 first:border-t-0">
      <p className="overline text-gold-600">{label}</p>
      <ul className="mt-4 flex flex-col gap-2 text-[0.9375rem] text-ink-soft">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The profile body (mirrors the informative sections on the public page).
 * `lead` renders the short biography; `bio` renders as its own block.
 */
export async function PersonProfileContent({
  shortBio,
  bio,
  education,
  qualifications,
  memberships,
  publications,
  barAdmissions,
  languages,
  practiceAreas,
  showCredentials = false,
}: PersonProfileContentProps) {
  const t = await getTranslations("personContent");
  return (
    <div>
      <h2 className="h2 text-navy-900">{t("profileHeading")}</h2>
      {shortBio && <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-soft">{shortBio}</p>}

      {bio.trim() && (
        <div className="mt-6 max-w-3xl">
          <ArticleMarkdown source={bio} />
        </div>
      )}

      {practiceAreas.length > 0 && (
        <div className="mt-8 border-t border-line pt-6">
          <p className="overline text-gold-600">{t("practicesOverline")}</p>
          <ul className="mt-4 flex flex-col gap-2 text-[0.9375rem] text-ink-soft">
            {practiceAreas.map((area) => (
              <li key={area.slug}>
                <Link
                  href={`/practice-areas/${area.slug}`}
                  className="text-navy-900 underline underline-offset-3 hover:text-gold-600"
                >
                  {area.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showCredentials && (
        <div className="mt-10 flex flex-col gap-5">
          <Section label={t("education")} items={education} />
          <Section label={t("qualifications")} items={qualifications} />
          <Section label={t("memberships")} items={memberships} />
          <Section label={t("publications")} items={publications} />
          <Section label={t("barAdmissions")} items={barAdmissions} />
          <Section label={t("languages")} items={languages} />
        </div>
      )}
    </div>
  );
}