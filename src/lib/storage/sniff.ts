import "server-only";

/**
 * Minimal binary content sniffing for the allowed upload types. Used to verify
 * the declared MIME type against the actual bytes (never trust the browser's
 * `File.type` alone) and to extract intrinsic dimensions for images.
 */

export type SniffedImage = {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  width: number;
  height: number;
};

export type SniffedDocument = {
  mimeType: "application/pdf";
};

export type SniffResult = SniffedImage | SniffedDocument | { mimeType: null };

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] << 24) |
    (bytes[offset + 1] << 16) |
    (bytes[offset + 2] << 8) |
    bytes[offset + 3]
  );
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function sniffJpeg(bytes: Uint8Array): SniffedImage | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) break;
    const length = readUint16(bytes, offset + 2);
    if (length < 2) return null;
    const c = bytes[offset + 4] ?? 0;
    const h0 = bytes[offset + 5] ?? 0;
    const w0 = bytes[offset + 7] ?? 0;
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      return {
        mimeType: "image/jpeg",
        height: (c << 8) | h0,
        width: (bytes[offset + 6] << 8) | w0,
      };
    }
    offset += 2 + length;
  }
  return null;
}

function sniffPng(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== signature[i]) return null;
  }
  return {
    mimeType: "image/png",
    width: readUint32(bytes, 16),
    height: readUint32(bytes, 20),
  };
}

function sniffWebp(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 30) return null;
  if (String.fromCharCode(...Array.from(bytes.slice(0, 4))) !== "RIFF") return null;
  if (String.fromCharCode(...Array.from(bytes.slice(8, 12))) !== "WEBP") return null;
  const fourcc = String.fromCharCode(...Array.from(bytes.slice(12, 16)));
  if (fourcc === "VP8L") {
    return {
      mimeType: "image/webp",
      width: ((bytes[21] & 0x3f) << 8) | (bytes[20] & 0xff) + 1,
      height: ((bytes[24] & 0x3f) << 8) | (bytes[23] & 0xff) + 1,
    };
  }
  if (fourcc === "VP8 " || fourcc === "VP8X") {
    // VP8 lossy stores little-endian 14-bit dims at bytes 26-29 for chunk data.
    const width = ((bytes[27] & 0x3f) << 8) | bytes[26];
    const height = ((bytes[29] & 0x3f) << 8) | bytes[28];
    return { mimeType: "image/webp", width, height };
  }
  return null;
}

function sniffPdf(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length < 8) return null;
  const head = String.fromCharCode(...Array.from(bytes.slice(0, 8)));
  return head.startsWith("%PDF-") ? { mimeType: "application/pdf" } : null;
}

/** Detect the actual binary type of an uploaded buffer. */
export function sniffObject(bytes: Uint8Array): SniffResult {
  const jpeg = sniffJpeg(bytes);
  if (jpeg) return jpeg;
  const png = sniffPng(bytes);
  if (png) return png;
  const webp = sniffWebp(bytes);
  if (webp) return webp;
  const pdf = sniffPdf(bytes);
  if (pdf) return pdf;
  return { mimeType: null };
}