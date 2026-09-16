// Node loader hook: resolves the repo's `@/` path alias to real files so plain
// Node can import TS modules that use the alias. Run with:
//   node --env-file-if-exists=.env.local --import ./tests/hooks/register.mjs --test tests/validate.test.ts tests/search.test.ts
import { pathToFileURL, fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { join } from "node:path";

// Hook lives at <repoRoot>/tests/hooks — ascend to the repo root.
const repoRoot = join(import.meta.dirname, "..", "..");

const candidates = (specifier) => {
  const rel = specifier.slice(2); // strip "@/"
  const base = join(repoRoot, "src", rel);
  return [
    `${base}.ts`,
    `${base}.tsx`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    base,
  ];
};

const relativeCandidates = (basePath) => [
  basePath,
  `${basePath}.ts`,
  `${basePath}.tsx`,
  join(basePath, "index.ts"),
  join(basePath, "index.tsx"),
];

export function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return {
      url: pathToFileURL(join(import.meta.dirname, "server-only-stub.mjs")).href,
      shortCircuit: true,
    };
  }
  if (specifier.startsWith("@/")) {
    for (const candidate of candidates(specifier)) {
      if (existsSync(candidate)) {
        return {
          url: pathToFileURL(candidate).href,
          shortCircuit: true,
        };
      }
    }
    throw new Error(`Cannot resolve alias specifier in tests: ${specifier}`);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
    // Bare relative imports inside repo modules are extensionless TS ("ranges",
    // not "ranges.ts"); node ESM cannot resolve them without help.
    for (const candidate of relativeCandidates(fileURLToPath(new URL(specifier, context.parentURL)))) {
      if (existsSync(candidate)) {
        return {
          url: pathToFileURL(candidate).href,
          shortCircuit: true,
        };
      }
    }
  }
  return nextResolve(specifier, context);
}