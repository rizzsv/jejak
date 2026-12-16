import DOMPurify from "dompurify";
import { Marked } from "marked";

const marked = new Marked({ gfm: true, breaks: true, async: false });

/**
 * Markdown to safe HTML. Text is stored exactly as typed; sanitizing happens here, at render time
 * (RIZ-100, RIZ-113), so a stored `<script>` or `javascript:` link never runs. Links open in a new
 * tab without an opener.
 */
export function renderMarkdown(source: string): string {
  const html = marked.parse(source) as string;
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "button", "iframe", "object", "embed"],
    FORBID_ATTR: ["style"],
  });
}

let hooked = false;
/** Adds target/rel to links once; DOMPurify hooks are global. */
export function installMarkdownLinkHook() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.getAttribute("href")) {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
}
installMarkdownLinkHook();
