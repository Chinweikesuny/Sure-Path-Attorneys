import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { MediaImage } from "@/components/content/media-image";
import type { TeamMemberPublic } from "@/lib/queries/team";

type PersonCardProps = {
  person: TeamMemberPublic;
  areas?: string[];
  className?: string;
};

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
            className="object-cover object-[50%_20%] transition-transform duration-[900ms] ease-out group-hover:scale-[1.015]"
          />
        ) : (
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
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/35 via-transparent to-transparent opacity-0 transition-opacity duration-[var(--duration-base)] group-hover:opacity-100" />
      </div>

      <div className="mt-5 border-t border-line pt-5">
        <h3 className="font-serif text-[1.7rem] leading-tight tracking-[-0.01em] text-navy-900 transition-colors group-hover:text-navy-700">{person.name}</h3>
        <p className="mt-2 text-[0.9375rem] font-medium text-gold-700">{person.title}</p>
        {areas.length > 0 && (
          <p className="mt-3 text-small leading-relaxed text-ink-faint line-clamp-2">{areas.join(" / ")}</p>
        )}
      </div>
    </Link>
  );
}
