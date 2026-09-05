import "server-only";
import { randomBytes } from "node:crypto";

const ALLOWED_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "pdf",
]);

const NAMESPACES = new Set([
  "team",
  "articles",
  "reports",
  "careers",
  "documents",
  "general",
]);

function safeSegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function extensionFor(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(ext)) return "bin";
  return ext;
}

export function namespaceFor(kind: string): string {
  switch (kind) {
    case "TEAM_PHOTO":
      return "team";
    case "ARTICLE_COVER":
    case "GENERAL_IMAGE":
      return "articles";
    case "MONTHLY_REPORT":
      return "reports";
    case "CV":
      return "careers";
    case "GENERAL_DOCUMENT":
      return "documents";
    default:
      return "general";
  }
}

export function buildObjectKey(opts: {
  kind: string;
  originalFilename: string;
}): string {
  const namespace = namespaceFor(opts.kind);
  if (!NAMESPACES.has(namespace)) throw new Error("Unknown media namespace");
  const ext = extensionFor(opts.originalFilename);
  const base = safeSegment(opts.originalFilename.replace(/\.[^.]+$/, "")) || "asset";
  const nonce = randomBytes(6).toString("hex");
  return `${namespace}/${base}-${nonce}.${ext}`;
}

export function assertValidObjectKey(key: string): void {
  if (!key || key.length > 300) throw new Error("Invalid object key");
  if (key.startsWith("/") || key.includes("\\")) throw new Error("Invalid object key");
  const parts = key.split("/");
  if (parts.length < 2 || parts.some((p) => !p || p === "." || p.includes(".."))) {
    throw new Error("Invalid object key");
  }
}

export function filenameFromObjectKey(key: string): string {
  const safeKey = key.replace(/[^a-zA-Z0-9._/-]/g, "_");
  return safeKey.split("/").pop() ?? key;
}