/**
 * Pure formatting helpers for admin UI (safe for client and server).
 */

/** Humanise an audit action code, e.g. ADMIN_INVITED -> "Administrator invited". */
export function auditActionLabel(action: string): string {
  const words = action.toLowerCase().split("_");
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

/** Humanise an entity type code, e.g. MonthlyReport -> "monthly report". */
export function auditEntityLabel(entityType: string): string {
  const spaced = entityType.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return spaced;
}

/** Simple relative timestamp used in activity lists. */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now - then);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}