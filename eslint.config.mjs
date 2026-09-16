import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import i18next from "eslint-plugin-i18next";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // i18n linting — warn on hardcoded English in public-facing components.
  // Admin pages are excluded since they stay English-only (Phase 33 scope).
  {
    files: ["src/app/[locale]/**/*.{ts,tsx}", "src/components/(home|layout|ui|content|search|careers|newsletter|public)/**/*.{ts,tsx}"],
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": "warn",
    },
  },
]);

export default eslintConfig;
