/**
 * Careers content.
 *
 * Vacancies are illustrative placeholders that demonstrate the careers
 * system's eventual structure. They are not live openings. No benefits,
 * salaries or employment terms are asserted.
 *
 * Structure mirrors the eventual Prisma Job model.
 */

export type Job = {
  slug: string;
  title: string;
  department: string;
  location: string;
  type: string;
  experience: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
  placeholder: boolean;
};

export const jobs: Job[] = [
  {
    slug: "associate-commercial-corporate",
    title: "Associate — Corporate & Commercial",
    department: "Corporate & Commercial",
    location: "Abuja", // [[PLACEHOLDER]]
    type: "Full-time",
    experience: "1–3 years post-qualification",
    summary:
      "A placeholder vacancy describing the intended role for an associate supporting corporate and commercial work. Specific requirements will be confirmed by the firm.",
    responsibilities: [
      "Support the team across corporate and commercial matters",
      "Prepare and review agreements and transaction documents",
      "Conduct legal research and due diligence",
      "Assist with client and regulator correspondence",
    ],
    requirements: [
      "Admission to the Nigerian Bar",
      "Strong drafting and analytical skills",
      "Ability to work collaboratively in a team",
    ],
    placeholder: true,
  },
  {
    slug: "intern-candidate-attorney",
    title: "Candidate Attorney / Intern",
    department: "Multiple departments",
    location: "Abuja", // [[PLACEHOLDER]]
    type: "Internship",
    experience: "Final-year or recent call",
    summary:
      "A placeholder description of an internship opportunity for recent graduates and final-year students.",
    responsibilities: [
      "Support lawyers with research and drafting",
      "Attend and assist with client matters",
      "Develop practical legal skills across the practice",
    ],
    requirements: [
      "Enrolled in or recently completed law school",
      "Strong academic record",
      "Enthusiasm for a career in commercial law",
    ],
    placeholder: true,
  },
];

export function getJob(slug: string): Job | undefined {
  return jobs.find((job) => job.slug === slug);
}
