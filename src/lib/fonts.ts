import { Fraunces, Inter } from "next/font/google";

/**
 * Central font registry for the public website.
 *
 * The design system references these variables (--font-fraunces, --font-inter)
 * from the global CSS `@theme` block. To change the type pairing later
 * (e.g. from the admin theme settings), swap the font here and update the
 * variable binding in `globals.css` — no component changes are required.
 */

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

/** Combine the font variables for application to the root <html> element. */
export const fontVariables = `${fraunces.variable} ${inter.variable}`;
