/**
 * "/" menu of the document editor (RIZ-114). Typing "/" at the start of a line opens a list of
 * blocks; choosing one replaces "/query" with the block's markdown.
 */
export const SLASH_BLOCKS = [
  { id: "h1", insert: "# ", keywords: "judul heading h1" },
  { id: "h2", insert: "## ", keywords: "judul heading h2" },
  { id: "h3", insert: "### ", keywords: "judul heading h3" },
  { id: "bullet", insert: "- ", keywords: "daftar poin bullet list" },
  { id: "numbered", insert: "1. ", keywords: "daftar nomor numbered list" },
  { id: "todo", insert: "- [ ] ", keywords: "tugas todo checklist" },
  { id: "quote", insert: "> ", keywords: "kutipan quote" },
  { id: "code", insert: "```\n\n```", caretOffset: 4, keywords: "kode code" },
  {
    id: "table",
    insert: "| Kolom | Kolom |\n| --- | --- |\n|  |  |",
    // Inside the first body cell, after "| Kolom | Kolom |\n| --- | --- |\n| ".
    caretOffset: 34,
    keywords: "tabel table",
  },
  { id: "divider", insert: "---\n", keywords: "garis pemisah divider hr" },
] as const;

export type SlashBlock = (typeof SLASH_BLOCKS)[number];
export type SlashBlockId = SlashBlock["id"];

/** Active "/query" before the caret: "/" must open the line and the query has no spaces. */
export function slashQueryAt(text: string, caret: number): { start: number; query: string } | null {
  const lineStart = text.lastIndexOf("\n", caret - 1) + 1;
  if (text[lineStart] !== "/") return null;
  const query = text.slice(lineStart + 1, caret);
  if (/\s/.test(query) || query.length > 20) return null;
  return { start: lineStart, query };
}

export function filterBlocks(query: string, label: (id: SlashBlockId) => string): SlashBlock[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...SLASH_BLOCKS];
  return SLASH_BLOCKS.filter(
    (block) => label(block.id).toLowerCase().includes(needle) || block.keywords.includes(needle),
  );
}

/** Replaces text[start, end) ("/query") with the block; returns the new text and caret. */
export function applyBlock(
  text: string,
  start: number,
  end: number,
  block: SlashBlock,
): { text: string; caret: number } {
  const next = text.slice(0, start) + block.insert + text.slice(end);
  const offset = "caretOffset" in block ? block.caretOffset : block.insert.length;
  return { text: next, caret: start + offset };
}
