/**
 * Shared CSV building for administrator exports (Phase 21).
 *
 * Every cell is neutralised against spreadsheet formula injection before it is
 * quoted: a value whose first character is a spreadsheet formula or control
 * character (`=`, `+`, `-`, `@`, tab, CR, LF or leading whitespace) is
 * prefixed with a single quote so spreadsheet software treats it as text, not
 * as an executable formula. Cells are always wrapped in double quotes (inner
 * quotes doubled) so commas, quotes and newlines survive round-trips.
 *
 * Pure module — no I/O, no server-only marker — so node:test can pin the
 * behaviour for both the report-lead and newsletter CSV exports.
 */

/** Neutralise an untrusted cell value against spreadsheet formula injection. */
export function escapeCsvValue(value: string): string {
  let safe = value;
  if (/^[=\+\-@\t\r\n ]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

function cellToString(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  return value;
}

/**
 * Build a complete CSV document from rows of cell values. The first row is
 * typically the header. Every cell is formula-neutralised and quoted.
 */
export function buildCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((row) => row.map((cell) => escapeCsvValue(cellToString(cell))).join(","))
    .join("\n");
}