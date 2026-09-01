export type ClassValue = string | number | null | false | undefined | ClassValue[];

/**
 * Tiny class-name combiner. Filters falsy values and flattens arrays so
 * components can compose conditional utility classes safely without an
 * external dependency.
 */
export function cn(...values: ClassValue[]): string {
  const parts: string[] = [];

  const walk = (value: ClassValue): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (typeof value === "string" && value.length > 0) {
      parts.push(value);
    }
  };

  for (const value of values) walk(value);
  return parts.join(" ");
}
