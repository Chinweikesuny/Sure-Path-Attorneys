import { Link } from "@/i18n/navigation";
import { Arrow } from "@/components/ui/arrow";
import { formatIssueLabel, type IssueLabelReport } from "@/lib/reports/format";

type ReportEditionRowProps = {
  title: string;
  /** Report metadata used to render the edition/issue/date string. */
  issue: IssueLabelReport;
  href: string;
};

/**
 * One previous-edition row: report title, edition/issue metadata, and a
 * trailing chevron, with the whole row clickable. Hover communicates
 * interactivity through a surface shift, title emphasis and chevron movement.
 */
export function ReportEditionRow({ title, issue, href }: ReportEditionRowProps) {
  return (
    <li>
      <Link
        href={href}
        className="group flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 transition-colors hover:bg-sand sm:flex-nowrap"
      >
        <span className="min-w-0">
          <span className="h3 block text-navy-900 transition-colors group-hover:text-gold-600">
            {title}
          </span>
          <span className="mt-1 block text-small text-ink-faint">
            {formatIssueLabel(issue)}
          </span>
        </span>
        <Arrow className="shrink-0 text-gold-600 group-hover:translate-x-1" />
      </Link>
    </li>
  );
}