import "server-only";

/**
 * Binary content sniffing for the allowed upload types. Verifies the declared
 * MIME type against the actual bytes (never trust the browser's `File.type`
 * alone) and extracts intrinsic dimensions for images.
 */

export type SniffedImage = {
  mimeType:
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "image/gif"
    | "image/bmp"
    | "image/tiff"
    | "image/svg+xml"
    | "image/avif"
    | "image/heic"
    | "image/jxl"
    | "image/x-icon";
  width?: number;
  height?: number;
};

export type SniffedDocument = {
  mimeType:
    | "application/pdf"
    | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    | "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    | "application/vnd.ms-office"
    | "application/zip"
    | "application/gzip"
    | "text/plain";
};

export type SniffedVideo = {
  mimeType:
    | "video/mp4"
    | "video/quicktime"
    | "video/webm"
    | "video/x-matroska"
    | "video/x-msvideo"
    | "video/mpeg";
};

export type SniffedAudio = {
  mimeType: "audio/mpeg" | "audio/wav" | "audio/ogg" | "audio/flac" | "audio/mp4";
};

export type SniffResult =
  | SniffedImage
  | SniffedDocument
  | SniffedVideo
  | SniffedAudio
  | { mimeType: null };

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[start + i] ?? 0);
  }
  return out;
}

function hasSignature(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/** Search for an ASCII needle within the first `scan` bytes (OOXML/EBML markers live near the header). */
function containsAscii(bytes: Uint8Array, needle: string, scan = 16 * 1024): boolean {
  const limit = Math.min(bytes.length, scan);
  const first = needle.charCodeAt(0);
  outer: for (let i = 0; i <= limit - needle.length; i++) {
    if (bytes[i] !== first) continue;
    for (let j = 1; j < needle.length; j++) {
      if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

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

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

/** Case-insensitive ASCII search within the first `scan` bytes. */
function containsAsciiCI(bytes: Uint8Array, needle: string, scan = 16 * 1024): boolean {
  const limit = Math.min(bytes.length, scan);
  const first = needle.charCodeAt(0);
  outer: for (let i = 0; i <= limit - needle.length; i++) {
    if ((bytes[i] | 0x20) !== first) continue;
    for (let j = 1; j < needle.length; j++) {
      if ((bytes[i + j] | 0x20) !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

function sniffJpeg(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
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
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      return {
        mimeType: "image/jpeg",
        height: readUint16(bytes, offset + 5),
        width: readUint16(bytes, offset + 7),
      };
    }
    offset += 4 + length;
  }
  return null;
}

function sniffPng(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!hasSignature(bytes, signature)) return null;
  return {
    mimeType: "image/png",
    width: readUint32(bytes, 16),
    height: readUint32(bytes, 20),
  };
}

function sniffWebp(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null;
  const fourcc = ascii(bytes, 12, 4);
  if (fourcc === "VP8L") {
    return {
      mimeType: "image/webp",
      width: (((bytes[21] & 0x3f) << 8) | bytes[20]) + 1,
      height: (((bytes[24] & 0x3f) << 8) | bytes[23]) + 1,
    };
  }
  if (fourcc === "VP8 ") {
    return { mimeType: "image/webp", width: readUint16LE(bytes, 26), height: readUint16LE(bytes, 28) };
  }
  if (fourcc === "VP8X") {
    const width = (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)) + 1;
    const height = (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) + 1;
    return { mimeType: "image/webp", width, height };
  }
  if (fourcc === "ANIM" || fourcc === "ANMF") return { mimeType: "image/webp" };
  return null;
}

function sniffGif(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 14) return null;
  const header = ascii(bytes, 0, 6);
  if (header !== "GIF87a" && header !== "GIF89a") return null;
  return {
    mimeType: "image/gif",
    width: bytes[6] | (bytes[7] << 8),
    height: bytes[8] | (bytes[9] << 8),
  };
}

function sniffBmp(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 26 || ascii(bytes, 0, 2) !== "BM") return null;
  return {
    mimeType: "image/bmp",
    width: readUint32LE(bytes, 18),
    height: readUint32LE(bytes, 22),
  };
}

function sniffTiff(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 4) return null;
  if (hasSignature(bytes, [0x49, 0x49, 0x2a, 0x00]) || hasSignature(bytes, [0x4d, 0x4d, 0x00, 0x2a]))
    return { mimeType: "image/tiff" };
  return null;
}

function sniffIco(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 8 || !hasSignature(bytes, [0x00, 0x00, 0x01, 0x00])) return null;
  const width = bytes[6] || 256;
  const height = bytes[7] || 256;
  return { mimeType: "image/x-icon", width, height };
}

function sniffJxl(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0x0a) return { mimeType: "image/jxl" };
  if (hasSignature(bytes, [0x00, 0x00, 0x00, 0x0c]) && ascii(bytes, 4, 4) === "JXL ")
    return { mimeType: "image/jxl" };
  return null;
}

/** Scalable vector graphics are XML text; look for an `<svg` root element. */
function sniffSvg(bytes: Uint8Array): SniffedDocument | SniffedImage | null {
  const limit = Math.min(bytes.length, 4096);
  if (limit < 8) return null;
  const head = ascii(bytes, 0, limit).replace(/^\uFEFF/, "").trimStart();
  if (head.startsWith("<?xml") || head.startsWith("<svg") || head.startsWith("<!doctype") || head.startsWith("<!--")) {
    return containsAsciiCI(bytes, "<svg") ? { mimeType: "image/svg+xml" } : null;
  }
  return null;
}

function sniffPdf(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length < 8) return null;
  return ascii(bytes, 0, 5) === "%PDF-" ? { mimeType: "application/pdf" } : null;
}

const OOXML_DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const OOXML_XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const OOXML_PPTX =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/**
 * Office Open XML files (.docx/.xlsx/.pptx) are zip containers. Disambiguate by
 * the presence of a `[Content_Types].xml` manifest plus the part markers stored
 * in the local file headers; anything else that starts with a zip header is a
 * plain archive.
 */
function sniffOoxmlOrZip(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length < 4 || !hasSignature(bytes, [0x50, 0x4b, 0x03, 0x04])) return null;
  if (!containsAscii(bytes, "[Content_Types].xml")) {
    return { mimeType: "application/zip" };
  }
  if (containsAscii(bytes, "word/")) return { mimeType: OOXML_DOCX };
  if (containsAscii(bytes, "xl/")) return { mimeType: OOXML_XLSX };
  if (containsAscii(bytes, "ppt/")) return { mimeType: OOXML_PPTX };
  return { mimeType: "application/zip" };
}

/** Legacy Microsoft Office files (.doc/.xls/.ppt) use the CFB/OLE compound format. */
function sniffOle(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length < 8 || !hasSignature(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))
    return null;
  return { mimeType: "application/vnd.ms-office" };
}

function sniffGzip(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length < 2 || !hasSignature(bytes, [0x1f, 0x8b])) return null;
  return { mimeType: "application/gzip" };
}

function sniffRiff(bytes: Uint8Array): SniffResult | null {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF") return null;
  const kind = ascii(bytes, 8, 4);
  if (kind === "WAVE") return { mimeType: "audio/wav" };
  if (kind === "AVI ") return { mimeType: "video/x-msvideo" };
  return null;
}

/** ISO BMFF containers carry an `ftyp` brand box at offset 4 (mp4/mov/m4a and the photographic AVIF/HEIC). */
function sniffIsobmff(bytes: Uint8Array): SniffResult | null {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== "ftyp") return null;
  const brand = ascii(bytes, 8, 4);
  if (brand === "qt  ") return { mimeType: "video/quicktime" };
  if (brand === "M4A " || brand === "M4B ") return { mimeType: "audio/mp4" };
  if (brand === "avif" || brand === "avis") return { mimeType: "image/avif" };
  if (brand === "heic" || brand === "heix" || brand === "hevc" || brand === "heis" || brand === "mif1" || brand === "msf1" || brand === "heif")
    return { mimeType: "image/heic" };
  return { mimeType: "video/mp4" };
}

/** Matroska-family containers (.webm/.mkv) open with an EBML header + DocType. */
function sniffEbml(bytes: Uint8Array): SniffResult | null {
  if (bytes.length < 4 || !hasSignature(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return null;
  if (containsAscii(bytes, "webm", 8 * 1024)) return { mimeType: "video/webm" };
  if (containsAscii(bytes, "matroska", 8 * 1024)) return { mimeType: "video/x-matroska" };
  return { mimeType: "video/webm" };
}

/** MPEG audio (.mp3) — ID3 tag or an MPEG frame-sync start (`1111 1111 111`). */
function sniffMpegAudio(bytes: Uint8Array): SniffedAudio | null {
  if (bytes.length < 2) return null;
  if (ascii(bytes, 0, 3) === "ID3") return { mimeType: "audio/mpeg" };
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return { mimeType: "audio/mpeg" };
  return null;
}

function sniffFlac(bytes: Uint8Array): SniffedAudio | null {
  if (bytes.length < 4 || !hasSignature(bytes, [0x66, 0x4c, 0x61, 0x43])) return null;
  return { mimeType: "audio/flac" };
}

function sniffOgg(bytes: Uint8Array): SniffedAudio | null {
  if (bytes.length < 4 || ascii(bytes, 0, 4) !== "OggS") return null;
  return { mimeType: "audio/ogg" };
}

/** MPEG program/transport video streams (.mpeg/.mpg). */
function sniffMpegVideo(bytes: Uint8Array): SniffedVideo | null {
  if (bytes.length < 4) return null;
  if (hasSignature(bytes, [0x00, 0x00, 0x01, 0xba]) || hasSignature(bytes, [0x00, 0x00, 0x01, 0xb3]))
    return { mimeType: "video/mpeg" };
  return null;
}

/** Last resort: printable UTF-8-ish text is stored as text/plain. */
function sniffText(bytes: Uint8Array): SniffedDocument | null {
  if (bytes.length === 0) return null;
  const limit = Math.min(bytes.length, 1024);
  for (let i = 0; i < limit; i++) {
    const b = bytes[i];
    const printable =
      b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b <= 0x7e) || b >= 0x80;
    if (!printable) return null;
  }
  return { mimeType: "text/plain" };
}

/** Detect the actual binary type of an uploaded buffer. */
export function sniffObject(bytes: Uint8Array): SniffResult {
  const jpeg = sniffJpeg(bytes);
  if (jpeg) return jpeg;
  const png = sniffPng(bytes);
  if (png) return png;
  const webp = sniffWebp(bytes);
  if (webp) return webp;
  const gif = sniffGif(bytes);
  if (gif) return gif;
  const bmp = sniffBmp(bytes);
  if (bmp) return bmp;
  const tiff = sniffTiff(bytes);
  if (tiff) return tiff;
  const ico = sniffIco(bytes);
  if (ico) return ico;
  const jxl = sniffJxl(bytes);
  if (jxl) return jxl;
  const pdf = sniffPdf(bytes);
  if (pdf) return pdf;
  const ooxmlOrZip = sniffOoxmlOrZip(bytes);
  if (ooxmlOrZip) return ooxmlOrZip;
  const ole = sniffOle(bytes);
  if (ole) return ole;
  const gzip = sniffGzip(bytes);
  if (gzip) return gzip;
  const riff = sniffRiff(bytes);
  if (riff) return riff;
  const isobmff = sniffIsobmff(bytes);
  if (isobmff) return isobmff;
  const ebml = sniffEbml(bytes);
  if (ebml) return ebml;
  const mpegAudio = sniffMpegAudio(bytes);
  if (mpegAudio) return mpegAudio;
  const flac = sniffFlac(bytes);
  if (flac) return flac;
  const ogg = sniffOgg(bytes);
  if (ogg) return ogg;
  const mpegVideo = sniffMpegVideo(bytes);
  if (mpegVideo) return mpegVideo;
  const svg = sniffSvg(bytes);
  if (svg) return svg;
  const text = sniffText(bytes);
  if (text) return text;
  return { mimeType: null };
}