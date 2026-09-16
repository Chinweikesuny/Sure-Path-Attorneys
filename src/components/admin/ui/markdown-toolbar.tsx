"use client";

import { useRef, useCallback, useLayoutEffect } from "react";
import { cn } from "@/lib/cn";

type FormatAction = {
  label: string;
  icon: string;
  wrap: [string, string];
  linePrefix?: boolean;
};

const ACTIONS: FormatAction[] = [
  { label: "Bold", icon: "B", wrap: ["**", "**"] },
  { label: "Italic", icon: "I", wrap: ["*", "*"] },
  { label: "Strikethrough", icon: "S", wrap: ["~~", "~~"] },
  { label: "Inline code", icon: "<>", wrap: ["`", "`"] },
  { label: "Heading 2", icon: "H2", wrap: ["## ", ""], linePrefix: true },
  { label: "Heading 3", icon: "H3", wrap: ["### ", ""], linePrefix: true },
  { label: "Bulleted list", icon: "\u2022", wrap: ["- ", ""], linePrefix: true },
  { label: "Numbered list", icon: "1.", wrap: ["1. ", ""], linePrefix: true },
  { label: "Blockquote", icon: "\u201C", wrap: ["> ", ""], linePrefix: true },
  { label: "Link", icon: "\u{1F517}", wrap: ["[", "](url)"] },
  { label: "Horizontal rule", icon: "\u2014", wrap: ["\n---\n", ""] },
];

function computeInsert(
  value: string,
  start: number,
  end: number,
  action: FormatAction,
): { text: string; cursorStart: number; cursorEnd: number } {
  const selected = value.slice(start, end);
  const [prefix, suffix] = action.wrap;

  if (action.linePrefix) {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = value.indexOf("\n", end);
    const actualEnd = lineEnd === -1 ? value.length : lineEnd;
    const lines = value.slice(lineStart, actualEnd).split("\n");

    const formatted = lines.map((line) => {
      if (selected.length > 0 && line.startsWith(prefix)) {
        return line.slice(prefix.length);
      }
      return prefix + line;
    });

    const newText = formatted.join("\n");
    const before = value.slice(0, lineStart);
    const after = value.slice(actualEnd);

    return {
      text: before + newText + after,
      cursorStart: lineStart + prefix.length,
      cursorEnd: lineStart + newText.length,
    };
  }

  if (selected.length > 0) {
    if (
      selected.startsWith(prefix) &&
      selected.endsWith(suffix) &&
      selected.length > prefix.length + suffix.length
    ) {
      const unwrapped = selected.slice(prefix.length, -suffix.length);
      return {
        text: value.slice(0, start) + unwrapped + value.slice(end),
        cursorStart: start,
        cursorEnd: start + unwrapped.length,
      };
    }

    const wrapped = prefix + selected + suffix;
    return {
      text: value.slice(0, start) + wrapped + value.slice(end),
      cursorStart: start + prefix.length,
      cursorEnd: start + wrapped.length - suffix.length,
    };
  }

  const placeholder = action.linePrefix ? "" : "text";
  const inserted = prefix + placeholder + suffix;

  return {
    text: value.slice(0, start) + inserted + value.slice(end),
    cursorStart: start + prefix.length,
    cursorEnd: start + prefix.length + placeholder.length,
  };
}

export function MarkdownToolbar({
  textareaRef,
  value,
  onChange,
  className,
}: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const cursorRef = useRef<{ start: number; end: number } | null>(null);

  useLayoutEffect(() => {
    if (cursorRef.current && textareaRef.current) {
      const { start, end } = cursorRef.current;
      textareaRef.current.setSelectionRange(start, end);
      textareaRef.current.focus();
      cursorRef.current = null;
    }
  });

  const handleAction = useCallback(
    (action: FormatAction) => {
      const ta = textareaRef.current;
      if (!ta) return;

      const result = computeInsert(value, ta.selectionStart, ta.selectionEnd, action);
      cursorRef.current = { start: result.cursorStart, end: result.cursorEnd };
      onChange(result.text);
    },
    [textareaRef, value, onChange],
  );

  const handleUndo = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    document.execCommand("undo");
  }, [textareaRef]);

  const handleRedo = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    document.execCommand("redo");
  }, [textareaRef]);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-0.5 rounded-t-[var(--radius-blob)] border border-b-0 border-line bg-sand px-2 py-1.5",
        className,
      )}
    >
      <button
        type="button"
        title="Undo"
        aria-label="Undo"
        onClick={handleUndo}
        className={cn(
          "inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded px-1.5",
          "text-xs font-medium text-ink-soft transition-colors",
          "hover:bg-navy-800/5 hover:text-navy-800",
          "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-500",
        )}
      >
        {"\u21A9"}
      </button>
      <button
        type="button"
        title="Redo"
        aria-label="Redo"
        onClick={handleRedo}
        className={cn(
          "inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded px-1.5",
          "text-xs font-medium text-ink-soft transition-colors",
          "hover:bg-navy-800/5 hover:text-navy-800",
          "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-500",
        )}
      >
        {"\u21AA"}
      </button>
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-line" />
      {ACTIONS.map((action) => (
        <button
          key={action.label}
          type="button"
          title={action.label}
          aria-label={action.label}
          onClick={() => handleAction(action)}
          className={cn(
            "inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded px-1.5",
            "text-xs font-medium text-ink-soft transition-colors",
            "hover:bg-navy-800/5 hover:text-navy-800",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-500",
          )}
        >
          {action.icon}
        </button>
      ))}
    </div>
  );
}
