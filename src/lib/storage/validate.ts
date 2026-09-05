import "server-only";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

const IMAGE_MIME = new Map<string, string[]>([
  ["image/jpeg", ["jpg", "jpeg"]],
  ["image/png", ["png"]],
  ["image/webp", ["webp"]],
]);

const DOCUMENT_MIME = new Map<string, string[]>([
  ["application/pdf", ["pdf"]],
]);

const ALLOWED_IMAGE_KINDS = new Set([
  "IMAGE",
  "TEAM_PHOTO",
  "ARTICLE_COVER",
  "GENERAL_IMAGE",
]);

const ALLOWED_DOCUMENT_KINDS = new Set([
  "DOCUMENT",
  "MONTHLY_REPORT",
  "CV",
  "GENERAL_DOCUMENT",
]);

export type UploadLimits = {
  imageKindWhitelist: ReadonlySet<string>;
  documentKindWhitelist: ReadonlySet<string>;
  imageMimeTypes: Map<string, string[]>;
  documentMimeTypes: Map<string, string[]>;
  maxImageBytes: number;
  maxDocumentBytes: number;
};

/** Immutable server-side policy for media uploads. */
export const UPLOAD_POLICY: UploadLimits = {
  imageKindWhitelist: ALLOWED_IMAGE_KINDS,
  documentKindWhitelist: ALLOWED_DOCUMENT_KINDS,
  imageMimeTypes: IMAGE_MIME,
  documentMimeTypes: DOCUMENT_MIME,
  maxImageBytes: MAX_IMAGE_BYTES,
  maxDocumentBytes: MAX_DOCUMENT_BYTES,
};

export type ValidationResult =
  | { valid: true; mimeType: string }
  | { valid: false; error: string };

/** Server-side MIME/extension/size/category validation. Never trust the client. */
export function validateUpload(input: {
  kind: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  policy?: UploadLimits;
}): ValidationResult {
  const policy = input.policy ?? UPLOAD_POLICY;
  const ext = input.originalFilename.split(".").pop()?.toLowerCase() ?? "";

  let mimeMap: Map<string, string[]>;
  if (policy.imageKindWhitelist.has(input.kind)) {
    mimeMap = policy.imageMimeTypes;
  } else if (policy.documentKindWhitelist.has(input.kind)) {
    mimeMap = policy.documentMimeTypes;
  } else {
    return { valid: false, error: "This media category does not accept file uploads." };
  }

  const allowedExtensions = mimeMap.get(input.mimeType) ?? [];
  if (!allowedExtensions.length) {
    return { valid: false, error: "Unsupported file type." };
  }
  if (!allowedExtensions.includes(ext)) {
    return { valid: false, error: "File extension does not match its type." };
  }

  const isImage = mimeMap === policy.imageMimeTypes;
  const limit = isImage ? policy.maxImageBytes : policy.maxDocumentBytes;
  if (input.sizeBytes > limit) {
    return {
      valid: false,
      error: isImage ? "Image exceeds 5 MB limit." : "Document exceeds 15 MB limit.",
    };
  }

  return { valid: true, mimeType: input.mimeType };
}