import type { MatterType } from "@prisma/client";

export const MATTER_TYPE_CODES: Record<MatterType, string> = {
  LITIGATION: "LIT",
  ARBITRATION: "ARB",
  MEDIATION: "MED",
  TRANSACTIONAL: "TRN",
  ADVISORY: "ADV",
  REGULATORY: "REG",
  OTHER: "OTH",
};

export function matterNumberPrefix(matterType: MatterType, year: number): string {
  return `SPA/${MATTER_TYPE_CODES[matterType]}/${year}/`;
}

export function nextMatterNumber(
  prefix: string,
  existingNumbers: readonly string[],
): string {
  let maxSequence = 0;
  for (const number of existingNumbers) {
    if (!number.startsWith(prefix)) continue;
    const suffix = number.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    const sequence = Number.parseInt(suffix, 10);
    if (Number.isSafeInteger(sequence) && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }
  return `${prefix}${String(maxSequence + 1).padStart(3, "0")}`;
}

export function lagosYear(now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric" }).format(now),
  );
}
