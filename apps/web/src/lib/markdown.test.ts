import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("renders headings, lists, code and tables", () => {
    const html = renderMarkdown(
      "# Judul\n\n- satu\n- dua\n\n`kode`\n\n| a | b |\n| - | - |\n| 1 | 2 |",
    );
    expect(html).toContain("<h1>Judul</h1>");
    expect(html).toContain("<li>satu</li>");
    expect(html).toContain("<code>kode</code>");
    expect(html).toContain("<table>");
  });

  it("removes scripts, event handlers and javascript: links", () => {
    const html = renderMarkdown(
      '<script>alert(1)</script><img src=x onerror="alert(2)">[klik](javascript:alert(3))<a href="javascript:alert(4)">x</a>',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toMatch(/href="?javascript:/i);
    expect(renderMarkdown("[klik](javascript:void)")).not.toMatch(/href="?javascript:/i);
  });

  it("opens links in a new tab without an opener", () => {
    expect(renderMarkdown("[Jejak](https://example.com)")).toContain(
      'href="https://example.com" target="_blank" rel="noopener noreferrer"',
    );
  });
});
