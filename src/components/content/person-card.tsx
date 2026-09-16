import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { MediaImage } from "@/components/content/media-image";
import type { TeamMemberPublic } from "@/lib/queries/team";

type PersonCardProps = {
  person: TeamMemberPublic;
  /**
   * Resolved display names of the member's practice areas, precomputed by the
   * calling (server) component from the DB-backed public query layer so cards
   * only ever show published areas.
   */
  areas?: string[];
  className?: string;
};

/**
 * Team profile card. Renders the member's profile photo when one is stored in
 * the media library; otherwise falls back to a neutral initials monogram so the
 * composition never depends on photography being present.
 */
export function PersonCard({ person, areas = [], className }: PersonCardProps) {
  return (
    <Link
      href={`/our-people/${person.slug}`}
      className={cn("group flex flex-col", className)}
    >
      <div className="relative aspect-[3/4] overflow-hidden bg-sand-deep">
        {person.photoUrl ? (
          <MediaImage
            src={person.photoUrl}
            alt={person.photoAlt ?? person.name}
            className="object-cover object-[50%_20%] transition-opacity duration-[var(--duration-base)] group-hover:opacity-90"
          />
        ) : (
          /* Portrait placeholder */
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-navy-800"
          >
            <span className="font-serif text-5xl text-gold-300/80">
              {person.name
                .split(" ")
                .filter((word) => /[a-zA-Z]/.test(word))
                .slice(0, 2)
                .map((word) => word[0])
                .join("")
                .toUpperCase() || "SP"}
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/60 to-transparent opacity-0 transition-opacity duration-[var(--duration-base)] group-hover:opacity-100" />
      </div>

      {/* Details */}
      <div className="mt-5 border-t border-line pt-4">
        <h3 className="h4 text-navy-900">{person.name}</h3>
        <p className="mt-1 text-[0.9375rem] text-gold-600">{person.title}</p>
        {areas.length > 0 && (
          <p className="mt-3 text-small text-ink-faint line-clamp-2">{areas.join(" · ")}</p>
        )}
      </div>
    </Link>
  );
}
