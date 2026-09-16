"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { MediaKind, MediaVisibility } from "@prisma/client";

type MediaPreviewProps = {
  id: string;
  kind: MediaKind;
  visibility: MediaVisibility;
  url: string;
  originalFilename: string | null;
  alt: string | null;
};

const RAW_IMAGE_KINDS: MediaKind[] = [
  MediaKind.IMAGE,
  MediaKind.TEAM_PHOTO,
  MediaKind.ARTICLE_COVER,
  MediaKind.GENERAL_IMAGE,
];

/**
 * Server-authored preview of a media asset. Private assets are resolved through
 * the authorized signed-URL endpoint so the object itself is never exposed to
 * an unauthenticated requester.
 */
export function MediaPreview({ id, kind, visibility, url, originalFilename, alt }: MediaPreviewProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(
    visibility === MediaVisibility.PUBLIC ? url : null,
  );
  const [loading, setLoading] = useState(visibility === MediaVisibility.PRIVATE);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visibility !== MediaVisibility.PRIVATE) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/admin/media/${id}/signed`);
        if (!res.ok) throw new Error("Could not resolve preview");
        const data = (await res.json()) as { url?: string };
        if (!cancelled && data.url) setResolvedUrl(data.url);
      } catch {
        if (!cancelled) setError("Preview unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, visibility]);

  if (loading) {
    return (
      <div className="flex h-40 max-w-md items-center justify-center rounded-[var(--radius-blob)] border border-line bg-sand text-sm text-ink-faint">
        Resolving preview…
      </div>
    );
  }

  if (error || !resolvedUrl) {
    return (
      <div className="flex h-40 max-w-md items-center justify-center rounded-[var(--radius-blob)] border border-line bg-sand text-sm text-ink-faint">
        {error ?? "No preview available."}
      </div>
    );
  }

  const isImage = RAW_IMAGE_KINDS.includes(kind);

  if (isImage) {
    // SVG bypasses the next/image optimizer (not supported); render it verbatim.
    if (/\.svg(\b|[?#])/i.test(resolvedUrl)) {
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={resolvedUrl} alt={alt ?? ""} className="max-h-80 max-w-md rounded-[var(--radius-blob)] border border-line object-contain" />;
    }
    return (
      <Image
        src={resolvedUrl}
        alt={alt ?? ""}
        width={640}
        height={360}
        unoptimized
        className="max-h-80 rounded-[var(--radius-blob)] border border-line object-contain"
      />
    );
  }

  const isVideo = kind === MediaKind.VIDEO;
  const isAudio = kind === MediaKind.AUDIO;

  if (isVideo) {
    return (
      <video
        src={resolvedUrl}
        controls
        className="max-h-80 w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-sand"
      />
    );
  }

  if (isAudio) {
    return (
      <audio
        src={resolvedUrl}
        controls
        className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-sand"
      />
    );
  }

  return (
    <div className="flex h-40 max-w-md flex-col items-center justify-center gap-2 rounded-[var(--radius-blob)] border border-line bg-sand text-sm text-ink-soft">
      <span aria-hidden="true" className="text-ink-faint">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M7 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
          <path d="M9 8h6M9 12h6M9 16h4" strokeLinecap="round" />
        </svg>
      </span>
      <span>{originalFilename ?? "Document"}</span>
    </div>
  );
}