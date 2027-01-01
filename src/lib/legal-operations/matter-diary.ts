import type { DiaryEventType, MatterType } from "@prisma/client";

export const MATTER_DIARY_SYNC_TAG = "matter-diary-auto-list";

export function defaultMatterDiaryEventType(matterType: MatterType): DiaryEventType {
  switch (matterType) {
    case "ARBITRATION":
      return "ARBITRATION_SESSION";
    case "MEDIATION":
      return "MEDIATION_SESSION";
    case "LITIGATION":
      return "HEARING";
    default:
      return "MEETING";
  }
}

function nineAmLagosUtcMs(localDate: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(localDate);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return Date.parse(`${get("year")}-${get("month")}-${get("day")}T09:00:00+01:00`);
}

export function nextMondayNineAmLagos(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekdayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const daysUntilMonday = (8 - weekdayIndex) % 7 || 7;
  const todayNineAm = Date.parse(`${get("year")}-${get("month")}-${get("day")}T09:00:00+01:00`);
  return new Date(todayNineAm + daysUntilMonday * 86_400_000);
}

export function defaultMatterDiaryStart(
  limitationDate: Date | null,
  now: Date = new Date(),
): Date {
  if (limitationDate && limitationDate.getTime() > now.getTime()) {
    return new Date(nineAmLagosUtcMs(limitationDate));
  }
  return nextMondayNineAmLagos(now);
}

export function toLagosDateTimeLocalInput(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
