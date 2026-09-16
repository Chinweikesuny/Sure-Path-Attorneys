import { Fraunces, Inter, Noto_Sans_SC } from "next/font/google";

/**
 * Central font registry for the public website.
 *
 * The design system references these variables (--font-fraunces, --font-inter)
 * from the global CSS `@theme` block. To change the type pairing later
 * (e.g. from the admin theme settings), swap the font here and update the
 * variable binding in `globals.css` — no component changes are required.
 *
 * CJK: `Noto Sans SC` is loaded only for zh pages (see `[locale]/layout.tsx`),
 * so the English/French build never pays the font-weight cost. The `zh`
 * data attribute on `<html>` routes Chinese rendering through it.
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

/** Simplified Chinese — loaded conditionally for the zh locale only. */
const notoSansSC = Noto_Sans_SC({
  variable: "--font-noto-sans-sc",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

/** Combine the font variables for application to the root <html> element. */
export const fontVariables = `${fraunces.variable} ${inter.variable}`;

/** Font set including the CJK face — used for `zh` pages. */
export const fontVariablesCjk = `${fraunces.variable} ${inter.variable} ${notoSansSC.variable}`;