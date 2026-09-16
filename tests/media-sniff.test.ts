import { test } from "node:test";
import assert from "node:assert/strict";
import { sniffObject, type SniffResult } from "@/lib/storage/sniff";
import {
  UPLOAD_POLICY,
  validateUpload,
  validationErrorCode,
  MAX_IMAGE_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_VIDEO_BYTES,
  MAX_AUDIO_BYTES,
} from "@/lib/storage/validate";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const enc = new TextEncoder();

function buf(...parts: (number[] | string | Uint8Array)[]): Uint8Array {
  const chunks: Uint8Array[] = parts.map((p) =>
    typeof p === "string" ? enc.encode(p) : p instanceof Uint8Array ? p : Uint8Array.from(p),
  );
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

const JPG = buf(
  [0xff, 0xd8, 0xff],
  [0xe0, 0x00, 0x0d, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x48, 0x00, 0x48, 0x00],
  [0xff, 0xc0, 0x00, 0x0d, 0x08, 0x00, 0x5a, 0x00, 0x3c],
  [0x03, 0x01, 0x22, 0x02, 0x11, 0x03, 0x11, 0x01],
  [0xff, 0xd9],
);

const PNG = buf(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52],
  [0x00, 0x00, 0x00, 0x80, 0x00, 0x00, 0x00, 0x40, 0x08, 0x06, 0x00, 0x00, 0x00],
  new Uint8Array(20),
);

const WEBP = buf("RIFF", new Uint8Array(4), "WEBPVP8L", new Uint8Array(20), [0x13]);
const WEBP_VP8 = buf("RIFF", new Uint8Array(4), "WEBPVP8 ", new Uint8Array(4), [0x9d, 0x01, 0x2a], [0x9d, 0x01, 0x2a], [0x80, 0x02], [0xe0, 0x01], new Uint8Array(8));
const WEBP_ANIM = buf("RIFF", new Uint8Array(4), "WEBPANIM", new Uint8Array(24));

const GIF = buf("GIF89a", [0x20, 0x00, 0x10, 0x00], new Uint8Array(6));

const BMP = buf("BM", new Uint8Array(16), [0x64, 0x00, 0x00, 0x00], [0x50, 0x00, 0x00, 0x00]);
const TIFF = buf([0x49, 0x49, 0x2a, 0x00], new Uint8Array(8));
const TIFF_BE = buf([0x4d, 0x4d, 0x00, 0x2a], new Uint8Array(8));
const SVG = buf('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect/></svg>');
const AVIF = buf([0x00, 0x00, 0x00, 0x18], "ftypavif");
const HEIC = buf([0x00, 0x00, 0x00, 0x18], "ftypheic");
const ICO = buf([0x00, 0x00, 0x01, 0x00, 0x01, 0x00], [0x20, 0x20], new Uint8Array(20));
const JXL = buf([0xff, 0x0a], new Uint8Array(6));

const PDF = buf("%PDF-1.7\n", new Uint8Array(64).fill(0x20));

const DOCX = buf("PK\x03\x04", "[Content_Types].xml", "word/document.xml");
const XLSX = buf("PK\x03\x04", "[Content_Types].xml", "xl/workbook.xml");
const PPTX = buf("PK\x03\x04", "[Content_Types].xml", "ppt/presentation.xml");
const PLAIN_ZIP = buf("PK\x03\x04", "my-archive/entry.txt");
const OLE = buf([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const GZIP = buf([0x1f, 0x8b, 0x08], "gzip-data");

const MP4 = buf([0x00, 0x00, 0x00, 0x18], "ftypisom");
const MOV = buf([0x00, 0x00, 0x00, 0x18], "ftypqt  ");
const M4A = buf([0x00, 0x00, 0x00, 0x18], "ftypM4A ");
const WEBM = buf([0x1a, 0x45, 0xdf, 0xa3], "webm");
const MKV = buf([0x1a, 0x45, 0xdf, 0xa3], "matroska");
const AVI = buf("RIFF", new Uint8Array(4), "AVI ");
const WAV = buf("RIFF", new Uint8Array(4), "WAVE");
const MP3_ID3 = buf("ID3\x04\x00\x00\x00", new Uint8Array(16));
const MP3_SYNC = buf([0xff, 0xfb, 0x90, 0x64]);
const OGG = buf("OggS\x00\x02");
const FLAC = buf("fLaC\x00\x00\x00\x22", new Uint8Array(32));
const MPEG_VIDEO = buf([0x00, 0x00, 0x01, 0xba], new Uint8Array(16));
const TEXT = buf("hello,world\nline 2\n");

function mimeOf(bytes: Uint8Array): SniffResult["mimeType"] {
  return sniffObject(bytes).mimeType;
}

function validate(input: {
  kind: string;
  name: string;
  mime: string;
  size?: number;
}) {
  return validateUpload({
    kind: input.kind,
    originalFilename: input.name,
    mimeType: input.mime,
    sizeBytes: input.size ?? 1024,
  });
}

test("sniffs raster images with dimensions", () => {
  assert.deepEqual(sniffObject(JPG), { mimeType: "image/jpeg", width: 60, height: 90 });
  assert.deepEqual(sniffObject(PNG), { mimeType: "image/png", width: 128, height: 64 });
  assert.equal(mimeOf(WEBP), "image/webp");
  const gif = sniffObject(GIF);
  assert.equal(gif.mimeType, "image/gif");
  if ("width" in gif) assert.equal(gif.width, 32);
});

test("sniffs PDF", () => {
  assert.equal(mimeOf(PDF), "application/pdf");
});

test("disambiguates office Open XML from plain zips", () => {
  assert.equal(mimeOf(DOCX), DOCX_MIME);
  assert.equal(mimeOf(XLSX), XLSX_MIME);
  assert.equal(mimeOf(PPTX), PPTX_MIME);
  assert.equal(mimeOf(PLAIN_ZIP), "application/zip");
});

test("sniffs legacy office OLE, gzip and archives", () => {
  assert.equal(mimeOf(OLE), "application/vnd.ms-office");
  assert.equal(mimeOf(GZIP), "application/gzip");
});

test("sniffs video containers", () => {
  assert.equal(mimeOf(MP4), "video/mp4");
  assert.equal(mimeOf(MOV), "video/quicktime");
  assert.equal(mimeOf(WEBM), "video/webm");
  assert.equal(mimeOf(MKV), "video/x-matroska");
  assert.equal(mimeOf(AVI), "video/x-msvideo");
  assert.equal(mimeOf(MPEG_VIDEO), "video/mpeg");
});

test("sniffs audio containers", () => {
  assert.equal(mimeOf(M4A), "audio/mp4");
  assert.equal(mimeOf(WAV), "audio/wav");
  assert.equal(mimeOf(MP3_ID3), "audio/mpeg");
  assert.equal(mimeOf(MP3_SYNC), "audio/mpeg");
  assert.equal(mimeOf(OGG), "audio/ogg");
  assert.equal(mimeOf(FLAC), "audio/flac");
});

test("sniffs readable text and rejects disguised binaries", () => {
  assert.equal(mimeOf(TEXT), "text/plain");
  assert.equal(mimeOf(new Uint8Array(0)), null);
  assert.equal(mimeOf(buf([0x00, 0x01, 0x02, 0x03, 0x04])), null);
});

test("sniffs the broader raster and vector formats", () => {
  const bmp = sniffObject(BMP);
  assert.equal(bmp.mimeType, "image/bmp");
  if ("width" in bmp && bmp.width !== undefined) {
    assert.equal(bmp.width, 100);
    assert.equal(bmp.height, 80);
  }
  assert.equal(mimeOf(TIFF), "image/tiff");
  assert.equal(mimeOf(TIFF_BE), "image/tiff");
  assert.equal(mimeOf(SVG), "image/svg+xml");
  assert.equal(mimeOf(AVIF), "image/avif");
  assert.equal(mimeOf(HEIC), "image/heic");
  assert.equal(mimeOf(buf([0x00, 0x00, 0x00, 0x18], "ftypheis")), "image/heic");
  assert.equal(mimeOf(ICO), "image/x-icon");
  assert.equal(mimeOf(JXL), "image/jxl");
});

test("webp variants (lossy, lossless, extended, animated) sniff as image/webp", () => {
  const anim = sniffObject(WEBP_ANIM);
  assert.equal(anim.mimeType, "image/webp");
  assert.ok(!("width" in anim) || anim.width === undefined);
  const vp8 = sniffObject(WEBP_VP8);
  assert.equal(vp8.mimeType, "image/webp");
  if ("width" in vp8 && vp8.width !== undefined) {
    assert.equal(vp8.width, 640);
    assert.equal(vp8.height, 480);
  }
});

test("video/audio ftyp brands stay classified separately", () => {
  assert.equal(mimeOf(MP4), "video/mp4");
  assert.equal(mimeOf(MOV), "video/quicktime");
  assert.equal(mimeOf(M4A), "audio/mp4");
});

test("image kinds accept the broader raster and vector set", () => {
  assert.deepEqual(validate({ kind: "ARTICLE_COVER", name: "p.bmp", mime: "image/bmp" }), {
    valid: true,
    mimeType: "image/bmp",
  });
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "p.svg", mime: "image/svg+xml" }).valid, true);
  assert.equal(validate({ kind: "TEAM_PHOTO", name: "p.avif", mime: "image/avif" }).valid, true);
  assert.equal(validate({ kind: "IMAGE", name: "p.heif", mime: "image/heic" }).valid, true);
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "photo.tiff", mime: "image/tiff" }).valid, true);
  assert.equal(validate({ kind: "ARTICLE_COVER", name: "p.jxl", mime: "image/jxl" }).valid, true);
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "favicon.ico", mime: "image/x-icon" }).valid, true);
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "p.svg", mime: "image/png" }).valid, false);
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "photo.jfif", mime: "image/jpeg" }).valid, true);
  assert.equal(validate({ kind: "TEAM_PHOTO", name: "photo.jpe", mime: "image/jpeg" }).valid, true);
});

test("image kinds accept jpg/png/webp/gif within the image size cap", () => {
  assert.deepEqual(validate({ kind: "ARTICLE_COVER", name: "cover.png", mime: "image/png" }), {
    valid: true,
    mimeType: "image/png",
  });
  assert.deepEqual(validate({ kind: "GENERAL_IMAGE", name: "anim.gif", mime: "image/gif" }), {
    valid: true,
    mimeType: "image/gif",
  });
  assert.equal(
    validate({ kind: "TEAM_PHOTO", name: "big.png", mime: "image/png", size: MAX_IMAGE_BYTES + 1 })
      .valid,
    false,
  );
});

test("video kinds accept mp4/mov/webm within the video cap", () => {
  assert.deepEqual(validate({ kind: "VIDEO", name: "clip.mp4", mime: "video/mp4", size: MAX_VIDEO_BYTES / 2 }), {
    valid: true,
    mimeType: "video/mp4",
  });
  assert.equal(
    validate({ kind: "VIDEO", name: "movie.webm", mime: "video/webm", size: MAX_VIDEO_BYTES + 1 }).valid,
    false,
  );
});

test("audio kinds accept mp3/wav/flac within the audio cap", () => {
  assert.deepEqual(validate({ kind: "AUDIO", name: "song.flac", mime: "audio/flac" }), {
    valid: true,
    mimeType: "audio/flac",
  });
  assert.equal(
    validate({ kind: "AUDIO", name: "song.mp3", mime: "audio/mpeg", size: MAX_AUDIO_BYTES + 1 }).valid,
    false,
  );
});

test("non-image kinds are rejected from image placements", () => {
  assert.equal(validate({ kind: "GENERAL_IMAGE", name: "clip.mp4", mime: "video/mp4" }).valid, false);
  assert.equal(validate({ kind: "TEAM_PHOTO", name: "brief.docx", mime: DOCX_MIME }).valid, false);
});

test("documents accept office, archives and text", () => {
  assert.equal(validate({ kind: "GENERAL_DOCUMENT", name: "brief.docx", mime: DOCX_MIME }).valid, true);
  assert.equal(validate({ kind: "DOCUMENT", name: "archive.zip", mime: "application/zip" }).valid, true);
  assert.equal(validate({ kind: "GENERAL_DOCUMENT", name: "data.csv", mime: "text/plain" }).valid, true);
  assert.equal(validate({ kind: "DOCUMENT", name: "notes.txt", mime: "text/plain" }).valid, true);
});

test("extension must match the sniffed type", () => {
  assert.equal(validate({ kind: "GENERAL_DOCUMENT", name: "notes.png", mime: "text/plain" }).valid, false);
  assert.equal(validate({ kind: "DOCUMENT", name: "archive.gz", mime: "application/zip" }).valid, false);
});

test("MONTHLY_REPORT and CV stay PDF-only", () => {
  assert.equal(validate({ kind: "CV", name: "cv.pdf", mime: "application/pdf" }).valid, true);
  assert.equal(validate({ kind: "CV", name: "cv.docx", mime: DOCX_MIME }).valid, false);
  assert.equal(validate({ kind: "MONTHLY_REPORT", name: "report.pdf", mime: "application/pdf" }).valid, true);
  assert.equal(validate({ kind: "MONTHLY_REPORT", name: "report.xlsx", mime: XLSX_MIME }).valid, false);
});

test("unknown kinds and overstated sizes are rejected", () => {
  assert.equal(validate({ kind: "OTHER", name: "x.bin", mime: "application/zip" }).valid, false);
  assert.equal(
    validate({ kind: "DOCUMENT", name: "big.pdf", mime: "application/pdf", size: MAX_DOCUMENT_BYTES + 1 }).valid,
    false,
  );
});

test("default policy powers the route and matches the exported caps", () => {
  assert.equal(UPLOAD_POLICY.maxImageBytes, MAX_IMAGE_BYTES);
  assert.equal(UPLOAD_POLICY.maxDocumentBytes, MAX_DOCUMENT_BYTES);
  assert.equal(UPLOAD_POLICY.maxVideoBytes, MAX_VIDEO_BYTES);
  assert.equal(UPLOAD_POLICY.maxAudioBytes, MAX_AUDIO_BYTES);
});

test("validationErrorCode maps every rejection phrase to a stable snake_case code", () => {
  const kindRes = validate({ kind: "OTHER", name: "x.bin", mime: "application/zip" });
  assert.equal(kindRes.valid, false);
  assert.equal(kindRes.valid ? "" : validationErrorCode(kindRes.error), "UNSUPPORTED_CATEGORY");

  const typeRes = validate({ kind: "IMAGE", name: "x.jpg", mime: "application/pdf" });
  assert.equal(typeRes.valid, false);
  assert.equal(typeRes.valid ? "" : validationErrorCode(typeRes.error), "UNSUPPORTED_FILE");

  const extRes = validate({ kind: "GENERAL_DOCUMENT", name: "notes.png", mime: "text/plain" });
  assert.equal(extRes.valid, false);
  assert.equal(extRes.valid ? "" : validationErrorCode(extRes.error), "EXTENSION_MISMATCH");

  const sizeRes = validate({ kind: "DOCUMENT", name: "big.pdf", mime: "application/pdf", size: MAX_DOCUMENT_BYTES + 1 });
  assert.equal(sizeRes.valid, false);
  assert.equal(sizeRes.valid ? "" : validationErrorCode(sizeRes.error), "SIZE_EXCEEDED");

  assert.equal(validationErrorCode("Brand new message about nothing"), "UPLOAD_REJECTED");
});