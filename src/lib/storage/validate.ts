import "server-only";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

const IMAGE_MIME = new Map<string, string[]>([
  ["image/jpeg", ["jpg", "jpeg", "jfif", "jpe"]],
  ["image/png", ["png"]],
  ["image/webp", ["webp"]],
  ["image/gif", ["gif"]],
  ["image/bmp", ["bmp"]],
  ["image/tiff", ["tif", "tiff"]],
  ["image/svg+xml", ["svg"]],
  ["image/avif", ["avif"]],
  ["image/heic", ["heic", "heif"]],
  ["image/jxl", ["jxl"]],
  ["image/x-icon", ["ico"]],
]);

const DOCUMENT_MIME = new Map<string, string[]>([
  ["application/pdf", ["pdf"]],
  [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ["docx"],
  ],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ["xlsx"]],
  [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ["pptx"],
  ],
  ["application/vnd.ms-office", ["doc", "xls", "ppt"]],
  ["application/zip", ["zip"]],
  ["application/gzip", ["gz"]],
  ["text/plain", ["txt", "csv", "json", "md", "log"]],
]);

/** Categories where content must remain PDF-only (premium gating, CV storage). */
const PDF_ONLY_MIME = new Map<string, string[]>([["application/pdf", ["pdf"]]]);

const VIDEO_MIME = new Map<string, string[]>([
  ["video/mp4", ["mp4"]],
  ["video/quicktime", ["mov"]],
  ["video/webm", ["webm"]],
  ["video/x-matroska", ["mkv"]],
  ["video/x-msvideo", ["avi"]],
  ["video/mpeg", ["mpeg", "mpg"]],
]);

const AUDIO_MIME = new Map<string, string[]>([
  ["audio/mpeg", ["mp3"]],
  ["audio/wav", ["wav"]],
  ["audio/ogg", ["ogg", "oga"]],
  ["audio/flac", ["flac"]],
  ["audio/mp4", ["m4a"]],
]);

const ALLOWED_IMAGE_KINDS = new Set([
  "IMAGE",
  "TEAM_PHOTO",
  "ARTICLE_COVER",
  "GENERAL_IMAGE",
]);

const ALLOWED_DOCUMENT_KINDS = new Set(["DOCUMENT", "GENERAL_DOCUMENT"]);

const PDF_ONLY_KINDS = new Set(["MONTHLY_REPORT", "CV"]);

const ALLOWED_VIDEO_KINDS = new Set(["VIDEO"]);

const ALLOWED_AUDIO_KINDS = new Set(["AUDIO"]);

export type UploadLimits = {
  imageKindWhitelist: ReadonlySet<string>;
  documentKindWhitelist: ReadonlySet<string>;
  pdfOnlyKindWhitelist: ReadonlySet<string>;
  videoKindWhitelist: ReadonlySet<string>;
  audioKindWhitelist: ReadonlySet<string>;
  imageMimeTypes: Map<string, string[]>;
  documentMimeTypes: Map<string, string[]>;
  pdfOnlyMimeTypes: Map<string, string[]>;
  videoMimeTypes: Map<string, string[]>;
  audioMimeTypes: Map<string, string[]>;
  maxImageBytes: number;
  maxDocumentBytes: number;
  maxVideoBytes: number;
  maxAudioBytes: number;
};

/** Immutable server-side policy for media uploads. */
export const UPLOAD_POLICY: UploadLimits = {
  imageKindWhitelist: ALLOWED_IMAGE_KINDS,
  documentKindWhitelist: ALLOWED_DOCUMENT_KINDS,
  pdfOnlyKindWhitelist: PDF_ONLY_KINDS,
  videoKindWhitelist: ALLOWED_VIDEO_KINDS,
  audioKindWhitelist: ALLOWED_AUDIO_KINDS,
  imageMimeTypes: IMAGE_MIME,
  documentMimeTypes: DOCUMENT_MIME,
  pdfOnlyMimeTypes: PDF_ONLY_MIME,
  videoMimeTypes: VIDEO_MIME,
  audioMimeTypes: AUDIO_MIME,
  maxImageBytes: MAX_IMAGE_BYTES,
  maxDocumentBytes: MAX_DOCUMENT_BYTES,
  maxVideoBytes: MAX_VIDEO_BYTES,
  maxAudioBytes: MAX_AUDIO_BYTES,
};

export type ValidationResult =
  | { valid: true; mimeType: string }
  | { valid: false; error: string };

/**
 * Stable machine error code for a `validateUpload` rejection phrase. Upload
 * surfaces surface these to the user; the route serializes `validationErrorCode`
 * (not the free-text phrase) so the client can render a real message instead of
 * the generic fallback.
 */
export function validationErrorCode(message: string): string {
  switch (message) {
    case "Unsupported file type.":
      return "UNSUPPORTED_FILE";
    case "File extension does not match its type.":
      return "EXTENSION_MISMATCH";
    case "This media category does not accept file uploads.":
      return "UNSUPPORTED_CATEGORY";
    default:
      return message.includes("exceeds") ? "SIZE_EXCEEDED" : "UPLOAD_REJECTED";
  }
}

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
  let limit: number;
  if (policy.imageKindWhitelist.has(input.kind)) {
    mimeMap = policy.imageMimeTypes;
    limit = policy.maxImageBytes;
  } else if (policy.videoKindWhitelist.has(input.kind)) {
    mimeMap = policy.videoMimeTypes;
    limit = policy.maxVideoBytes;
  } else if (policy.audioKindWhitelist.has(input.kind)) {
    mimeMap = policy.audioMimeTypes;
    limit = policy.maxAudioBytes;
  } else if (policy.pdfOnlyKindWhitelist.has(input.kind)) {
    mimeMap = policy.pdfOnlyMimeTypes;
    limit = policy.maxDocumentBytes;
  } else if (policy.documentKindWhitelist.has(input.kind)) {
    mimeMap = policy.documentMimeTypes;
    limit = policy.maxDocumentBytes;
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
  if (input.sizeBytes > limit) {
    const label =
      mimeMap === policy.imageMimeTypes
        ? "Image exceeds 5 MB limit."
        : mimeMap === policy.videoMimeTypes
          ? "Video exceeds 200 MB limit."
          : mimeMap === policy.audioMimeTypes
            ? "Audio exceeds 100 MB limit."
            : "Document exceeds 15 MB limit.";
    return { valid: false, error: label };
  }

  return { valid: true, mimeType: input.mimeType };
}