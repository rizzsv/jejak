import { describe, expect, it } from "vitest";
import { applyBlock, filterBlocks, SLASH_BLOCKS, slashQueryAt } from "./slash-blocks";

describe("slash menu", () => {
  it("opens only for a slash at the start of a line", () => {
    expect(slashQueryAt("/", 1)).toEqual({ start: 0, query: "" });
    expect(slashQueryAt("teks\n/jud", 9)).toEqual({ start: 5, query: "jud" });
    expect(slashQueryAt("a/b", 3)).toBeNull();
    expect(slashQueryAt("/dua kata", 9)).toBeNull();
    expect(slashQueryAt("https://x", 9)).toBeNull();
  });

  it("filters by the Indonesian label or a keyword", () => {
    const label = (id: string) => (id === "table" ? "Tabel" : id);
    expect(filterBlocks("tab", label).map((block) => block.id)).toEqual(["table"]);
    expect(filterBlocks("", label)).toHaveLength(SLASH_BLOCKS.length);
    expect(filterBlocks("todo", label).map((block) => block.id)).toEqual(["todo"]);
  });

  it("replaces /query with the block and puts the caret inside it", () => {
    const code = SLASH_BLOCKS.find((block) => block.id === "code");
    const h2 = SLASH_BLOCKS.find((block) => block.id === "h2");
    if (!code || !h2) throw new Error("missing block");
    expect(applyBlock("intro\n/kod", 6, 10, code)).toEqual({
      text: "intro\n```\n\n```",
      caret: 10,
    });
    expect(applyBlock("/j", 0, 2, h2)).toEqual({ text: "## ", caret: 3 });
    const table = SLASH_BLOCKS.find((block) => block.id === "table");
    if (!table) throw new Error("missing block");
    const inserted = applyBlock("/t", 0, 2, table);
    expect(inserted.text.slice(inserted.caret - 2, inserted.caret + 3)).toBe("|  | ");
    expect(inserted.text.lastIndexOf("\n")).toBeLessThan(inserted.caret);
  });
});
