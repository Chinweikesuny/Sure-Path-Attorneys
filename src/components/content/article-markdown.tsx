import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import { Prose } from "@/components/ui/prose";

/**
 * Renders article Markdown as sanitized, accessible HTML wrapped in the
 * editorial prose container.
 *
 * Security: `rehype-sanitize` runs on the server — the default schema strips
 * scripts, event handlers, `javascript:` URLs, <style>/<link> and unknown
 * elements, and normalizes boolean attributes. `react-markdown` builds a React
 * element tree rather than using dangerouslySetInnerHTML, so combined with the
 * sanitizer layer this is XSS-safe by construction. Article Markdown (stored
 * in the DB as source, rendered at request time) never expects raw executable
 * HTML.
 */
export function ArticleMarkdown({ source }: { source: string }) {
  return (
    <Prose>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeSanitize]]}>
        {source}
      </ReactMarkdown>
    </Prose>
  );
}