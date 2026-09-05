"use client";

import { useState } from "react";
import { AdminButton } from "@/components/admin/ui/admin-button";

type CvDownloadButtonProps = {
  mediaId: string;
  filename: string | null;
};

/** Resolves a short-lived signed URL for a private CV and opens the download. */
export function CvDownloadButton({ mediaId, filename }: CvDownloadButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/media/${mediaId}/signed`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { url?: string; public?: boolean };
      if (!data.url) throw new Error();
      window.open(data.url, "_blank", "noopener");
    } catch {
      setError("The CV could not be opened. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <AdminButton size="sm" variant="secondary" onClick={() => void download()} disabled={busy}>
        {busy ? "Preparing…" : filename ? `Open CV (${filename})` : "Open CV"}
      </AdminButton>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}