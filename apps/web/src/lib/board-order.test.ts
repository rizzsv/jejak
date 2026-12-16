import type { Board, CardSummary } from "@vaaleant/shared";
import { describe, expect, it } from "vitest";
import { applyMove, columnItems, moveFromItems } from "./board-order";

function card(id: string, columnId: string, position: string): CardSummary {
  return {
    id,
    number: 1,
    columnId,
    title: id,
    priority: "none",
    dueDate: null,
    position,
    labelIds: [],
    checklist: { done: 0, total: 0 },
    documentCount: 0,
    excerpt: "",
  };
}

const board: Board = {
  columns: [
    { id: "todo", name: "To do" },
    { id: "done", name: "Done" },
  ],
  cards: [card("b", "todo", "a1"), card("a", "todo", "a0"), card("c", "todo", "a2")],
  labels: [],
};

describe("board order", () => {
  it("lists every column, cards sorted by position", () => {
    expect(columnItems(board)).toEqual({ todo: ["a", "b", "c"], done: [] });
  });

  it("finds the neighbours of a moved card, or null when it did not move", () => {
    expect(moveFromItems(board, { todo: ["a", "c", "b"], done: [] }, "c")).toEqual({
      cardId: "c",
      columnId: "todo",
      afterId: "a",
      beforeId: "b",
    });
    expect(moveFromItems(board, { todo: ["a", "b", "c"], done: [] }, "b")).toBeNull();
    expect(moveFromItems(board, { todo: ["b", "c"], done: ["a"] }, "a")).toEqual({
      cardId: "a",
      columnId: "done",
      afterId: null,
      beforeId: null,
    });
  });

  it("places the moved card between its neighbours", () => {
    const after = applyMove(board, { cardId: "c", columnId: "todo", afterId: "a", beforeId: "b" });
    expect(columnItems(after).todo).toEqual(["a", "c", "b"]);
    const across = applyMove(board, {
      cardId: "b",
      columnId: "done",
      afterId: null,
      beforeId: null,
    });
    expect(columnItems(across)).toEqual({ todo: ["a", "c"], done: ["b"] });
  });

  it("still produces a key when neighbours share a position", () => {
    const tied: Board = {
      ...board,
      cards: [card("x", "todo", "a0"), card("y", "todo", "a0"), card("z", "done", "a0")],
    };
    const moved = applyMove(tied, { cardId: "z", columnId: "todo", afterId: "x", beforeId: "y" });
    expect(columnItems(moved).todo).toContain("z");
  });
});
