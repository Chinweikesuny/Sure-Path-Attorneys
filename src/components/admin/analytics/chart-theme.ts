/**
 * Chart theme for the Analytics dashboard.
 *
 * Anchored to the Sure Path Attorneys brand system — navy `#081840`, gold
 * `#A88038`, warm sand and ink. The palette stays within the navy/gold/slate
 * family; restrained differentiation is achieved through tone, not hue sprawl.
 */

export const CHART_PALETTE = ["#081840", "#A88038", "#46536B", "#8F6B2C", "#122A63"];

export const CHART_AXIS = "#6B7689";
export const CHART_GRID = "rgba(8, 24, 64, 0.10)";
export const CHART_FONT_SIZE = 11;
export const CHART_FONT_FAMILY = "Inter, system-ui, sans-serif";

/** Default series color; derived from the palette index of the series key. */
export function seriesColor(key: string, index = 0): string {
  const palette = CHART_PALETTE[index % CHART_PALETTE.length];
  return palette;
}

export const FOCUSED_STROKE = "#081840";
export const FOCUSED_FILL = "rgba(8, 24, 64, 0.08)";

export const DONUT_COLORS = ["#081840", "#A88038", "#46536B", "#D0B17E", "#8F6B2C", "#122A63"];