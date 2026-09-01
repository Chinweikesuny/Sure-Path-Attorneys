/**
 * Team content.
 *
 * Every entry below is a clearly identifiable PLACEHOLDER. No real lawyers,
 * qualifications, memberships or educational history are asserted. All values
 * marked with "placeholder:" or in the PLACEHOLDER comments must be replaced
 * with genuine firm data before launch.
 *
 * Structure mirrors the eventual Prisma TeamMember model.
 */

export type TeamMember = {
  slug: string;
  name: string;
  title: string;
  /** Practice-area slugs this member is associated with (filterable). */
  practiceAreas: string[];
  position: "Partner" | "Associate" | "Principal Partner" | string;
  shortBio: string;
  bio: string;
  education: string[];
  qualifications: string[];
  memberships: string[];
  publications: string[];
  email?: string;
  featured?: boolean;
  placeholder: boolean;
};

export const team: TeamMember[] = [
  {
    slug: "name-to-be-added-one",
    name: "Name to be added",
    title: "Partner",
    position: "Partner",
    practiceAreas: ["corporate-commercial", "banking-finance"],
    shortBio:
      "A senior member of the firm, to be profiled with an accompanying biography.",
    bio: "This profile is a placeholder. The biography for this partner — covering professional background, approach and experience — will be supplied by the firm before launch.",
    education: ["To be supplied by the firm"],
    qualifications: ["Bar admission — details to be confirmed"],
    memberships: ["Professional memberships to be confirmed"],
    publications: ["Selected publications to be confirmed"],
    featured: true,
    placeholder: true,
  },
  {
    slug: "name-to-be-added-two",
    name: "Name to be added",
    title: "Partner",
    position: "Partner",
    practiceAreas: ["dispute-resolution-litigation", "energy-natural-resources"],
    shortBio:
      "A member of the firm with a focus on dispute resolution and advisory work.",
    bio: "This profile is a placeholder. The biography for this partner will be supplied by the firm before launch.",
    education: ["To be supplied by the firm"],
    qualifications: ["Bar admission — details to be confirmed"],
    memberships: ["Professional memberships to be confirmed"],
    publications: ["Selected publications to be confirmed"],
    featured: true,
    placeholder: true,
  },
  {
    slug: "name-to-be-added-three",
    name: "Name to be added",
    title: "Associate",
    position: "Associate",
    practiceAreas: ["real-estate-property", "regulatory-compliance"],
    shortBio:
      "An associate member of the firm, to be profiled with an accompanying biography.",
    bio: "This profile is a placeholder. The biography for this associate will be supplied by the firm before launch.",
    education: ["To be supplied by the firm"],
    qualifications: ["Bar admission — details to be confirmed"],
    memberships: ["Professional memberships to be confirmed"],
    publications: ["Selected publications to be confirmed"],
    placeholder: true,
  },
  {
    slug: "name-to-be-added-four",
    name: "Name to be added",
    title: "Associate",
    position: "Associate",
    practiceAreas: ["technology-media-communications", "intellectual-property"],
    shortBio:
      "An associate member of the firm working across commercial and regulatory matters.",
    bio: "This profile is a placeholder. The biography for this associate will be supplied by the firm before launch.",
    education: ["To be supplied by the firm"],
    qualifications: ["Bar admission — details to be confirmed"],
    memberships: ["Professional memberships to be confirmed"],
    publications: ["Selected publications to be confirmed"],
    placeholder: true,
  },
];

export function getTeamMember(slug: string): TeamMember | undefined {
  return team.find((member) => member.slug === slug);
}
