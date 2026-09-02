import Link from "next/link";
import { getPracticeArea } from "@/content/practice-areas";

/**
 * Shared rendering of a team member's editable profile. Used both by the
 * public `/our-people/[slug]` page and the guarded admin preview so the two
 * always agree.
 *
 * The biography is stored as plain text (each non-blank line is a paragraph)
 * — see the Phase 5B report for why this is preferred over raw HTML.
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

function bioParagraphs(bio: string): string[] {
  return bio
    .split(/\r?\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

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
export function PersonProfileContent({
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
  const paragraphs = bioParagraphs(bio);

  return (
    <div>
      <h2 className="h2 text-navy-900">Profile</h2>
      {shortBio && <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-soft">{shortBio}</p>}

      {paragraphs.length > 0 && (
        <div className="prose-editorial mt-6 max-w-3xl">
          {paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      )}

      {practiceAreas.length > 0 && (
        <div className="mt-8 border-t border-line pt-6">
          <p className="overline text-gold-600">Practice areas</p>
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
          <Section label="Education" items={education} />
          <Section label="Qualifications" items={qualifications} />
          <Section label="Memberships" items={memberships} />
          <Section label="Publications" items={publications} />
          <Section label="Bar admissions" items={barAdmissions} />
          <Section label="Languages" items={languages} />
        </div>
      )}
    </div>
  );
}

/** Resolve practice-area slugs to displayable names (best-effort). */
export function resolvePracticeAreas(
  slugs: string[] | undefined | null,
): PersonProfileContentProps["practiceAreas"] {
  if (!slugs) return [];
  return slugs
    .map((slug) => {
      const area = getPracticeArea(slug);
      return area ? { slug, name: area.name } : null;
    })
    .filter((a): a is { slug: string; name: string } => a !== null);
}