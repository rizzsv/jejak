import type { Board, CardSummary } from "@vaaleant/shared";
import { describe, expect, it } from "vitest";
import {
  applyColumnOrder,
  applyMove,
  bottomPosition,
  columnItems,
  columnMove,
  moveFromItems,
  moveToBottom,
  pendingCard,
} from "./board-order";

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

describe("column order and new cards (RIZ-99, RIZ-104, RIZ-106)", () => {
  const three: Board = {
    columns: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ],
    cards: [card("x", "a", "a0"), card("y", "a", "a1")],
    labels: [],
  };

  it("gives the new order and the neighbours of a moved column", () => {
    expect(columnMove(three, "c", 0)).toEqual({
      order: ["c", "a", "b"],
      afterId: null,
      beforeId: "a",
    });
    expect(columnMove(three, "a", 1)).toEqual({
      order: ["b", "a", "c"],
      afterId: "b",
      beforeId: "c",
    });
    expect(columnMove(three, "a", 2)).toEqual({
      order: ["b", "c", "a"],
      afterId: "c",
      beforeId: null,
    });
    expect(columnMove(three, "a", 0)).toBeNull();
    expect(columnMove(three, "a", 3)).toBeNull();
    expect(columnMove(three, "missing", 0)).toBeNull();
    expect(applyColumnOrder(three, ["c", "a", "b"]).columns.map((column) => column.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("puts a pending card at the bottom of its column, with no number yet", () => {
    const pending = pendingCard(three, { tempId: "pending:1", columnId: "a", title: "Baru" });
    expect(pending).toMatchObject({ id: "pending:1", number: 0, columnId: "a", title: "Baru" });
    expect(pending.position > "a1").toBe(true);
    expect(pendingCard(three, { tempId: "p", columnId: "b", title: "x" }).position).toBe(
      bottomPosition(three, "b"),
    );
  });

  it("moves a card to the bottom of another column", () => {
    expect(moveToBottom(three, "x", "b")).toEqual({
      cardId: "x",
      columnId: "b",
      afterId: null,
      beforeId: null,
    });
    expect(moveToBottom(three, "y", "a")).toEqual({
      cardId: "y",
      columnId: "a",
      afterId: "x",
      beforeId: null,
    });
  });
});
