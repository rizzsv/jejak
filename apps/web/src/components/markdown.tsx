import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { renderMarkdown } from "@/lib/markdown";

/** Sanitized markdown (see lib/markdown). The only place HTML from user text reaches the DOM. */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  return (
    <div
      className={cn("markdown", className)}
      // Sanitized by DOMPurify in renderMarkdown.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
