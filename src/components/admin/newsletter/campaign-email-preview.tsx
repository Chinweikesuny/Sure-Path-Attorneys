"use client";

import { useEffect, useState } from "react";
import {
  renderCampaignEmailPreview,
  type CampaignPreviewState,
} from "@/lib/admin/campaign-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type View = "html" | "text";
type Device = "desktop" | "mobile";

type CampaignEmailPreviewProps = {
  subject: string;
  body: string;
};

/**
 * Live "as-sent" email preview (Phase 24). Renders the draft through the same
 * server-side pipeline a real send uses (markdown → sanitize → message with a
 * placeholder tokenized unsubscribe link) and shows it with an HTML/plaintext
 * toggle and a desktop/mobile switch. Preview is rendered into a sandboxed
 * iframe (no scripts), so the sanitized HTML cannot execute.
 */
export function CampaignEmailPreview({ subject, body }: CampaignEmailPreviewProps) {
  const [view, setView] = useState<View>("html");
  const [device, setDevice] = useState<Device>("desktop");
  const [preview, setPreview] = useState<CampaignPreviewState>({});
  const [loading, setLoading] = useState(false);

  // Render once with the editor state present at mount; the refresh handler
  // always sees the latest (possibly unsaved) values because it re-renders
  // with fresh props on every keystroke.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const result = await renderCampaignEmailPreview(subject, body);
      if (!cancelled) setPreview(result);
    };
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRefresh() {
    setLoading(true);
    const result = await renderCampaignEmailPreview(subject, body);
    setPreview(result);
    setLoading(false);
  }

  const tabClass = (active: boolean) =>
    [
      "rounded-[var(--radius-blob)] px-3 py-1.5 text-xs font-medium transition-colors",
      active ? "bg-navy-800 text-paper" : "text-ink-soft hover:bg-sand",
    ].join(" ");

  return (
    <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2" role="tablist" aria-label="Preview format">
          <button type="button" role="tab" aria-selected={view === "html"} className={tabClass(view === "html")} onClick={() => setView("html")}>
            HTML
          </button>
          <button type="button" role="tab" aria-selected={view === "text"} className={tabClass(view === "text")} onClick={() => setView("text")}>
            Plain text
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setDevice("desktop")} className={tabClass(device === "desktop")}>
            Desktop
          </button>
          <button type="button" onClick={() => setDevice("mobile")} className={tabClass(device === "mobile")}>
            Mobile
          </button>
          <AdminButton type="button" variant="ghost" size="sm" onClick={() => void handleRefresh()} disabled={loading}>
            {loading ? "Rendering…" : "Refresh preview"}
          </AdminButton>
        </div>
      </div>

      {preview.error && (
        <div role="alert" className="mt-3 rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800">
          {preview.error}
        </div>
      )}

      {preview.ok && preview.subject ? (
        <p className="mt-3 truncate text-xs text-ink-faint">
          Subject: <span className="text-ink">{preview.subject}</span>
        </p>
      ) : null}

      <div className="mt-3">
        {view === "html" ? (
          <div className={device === "mobile" ? "mx-auto max-w-[375px]" : "w-full"}>
            <iframe
              title="Email HTML preview"
              sandbox=""
              srcDoc={preview.html ?? ""}
              className="h-[420px] w-full rounded-[var(--radius-blob)] border border-line bg-white"
            />
          </div>
        ) : (
          <pre className="h-[420px] w-full overflow-auto whitespace-pre-wrap rounded-[var(--radius-blob)] border border-line bg-white p-4 text-xs leading-relaxed text-ink">
            {preview.text ?? ""}
          </pre>
        )}
      </div>
    </div>
  );
}