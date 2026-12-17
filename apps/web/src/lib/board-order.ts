import type { Board, CardSummary } from "@vaaleant/shared";
import { generateKeyBetween } from "fractional-indexing";

/** Binary string order, the same as SQLite's text comparison the API sorts with. */
function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Board order inside a column: (position, id), as the API returns it (ADR 0005). */
export function byPosition(a: CardSummary, b: CardSummary) {
  return compare(a.position, b.position) || compare(a.id, b.id);
}

export type ColumnItems = Record<string, string[]>;

/** Card ids per column, in board order. Every column is present, empty or not. */
export function columnItems(board: Board): ColumnItems {
  const items: ColumnItems = Object.fromEntries(board.columns.map((column) => [column.id, []]));
  for (const card of [...board.cards].sort(byPosition)) items[card.columnId]?.push(card.id);
  return items;
}

export interface Move {
  cardId: string;
  columnId: string;
  afterId: string | null;
  beforeId: string | null;
}

/** The move that puts `cardId` where it sits in `items`, or null if nothing changed. */
export function moveFromItems(board: Board, items: ColumnItems, cardId: string): Move | null {
  const columnId = Object.keys(items).find((id) => items[id]?.includes(cardId));
  if (columnId === undefined) return null;
  const list = items[columnId] ?? [];
  const index = list.indexOf(cardId);
  const move = {
    cardId,
    columnId,
    afterId: list[index - 1] ?? null,
    beforeId: list[index + 1] ?? null,
  };
  const before = columnItems(board)[columnId] ?? [];
  const unchanged =
    board.cards.find((card) => card.id === cardId)?.columnId === columnId &&
    before.indexOf(cardId) === index;
  return unchanged ? null : move;
}

/**
 * The board after `move`, computed the way the API does: a fractional key between the two
 * neighbours, or after the upper one when their keys tie. Used for the optimistic update.
 */
export function applyMove(board: Board, move: Move): Board {
  const position = (id: string | null) =>
    id === null ? null : (board.cards.find((card) => card.id === id)?.position ?? null);
  const low = position(move.afterId);
  const high = position(move.beforeId);
  let key: string;
  try {
    key = generateKeyBetween(low, high);
  } catch {
    key = generateKeyBetween(low, null);
  }
  return {
    ...board,
    cards: board.cards.map((card) =>
      card.id === move.cardId ? { ...card, columnId: move.columnId, position: key } : card,
    ),
  };
}

/**
 * Column `id` moved to index `to` (RIZ-99, RIZ-104): the new order and the neighbours the API
 * needs. Null when the column is already there.
 */
export function columnMove(
  board: Board,
  id: string,
  to: number,
): { order: string[]; afterId: string | null; beforeId: string | null } | null {
  const ids = board.columns.map((column) => column.id);
  const from = ids.indexOf(id);
  if (from === -1 || to < 0 || to >= ids.length || from === to) return null;
  const order = [...ids];
  order.splice(from, 1);
  order.splice(to, 0, id);
  return { order, afterId: order[to - 1] ?? null, beforeId: order[to + 1] ?? null };
}

/** The board with its columns in `order`, for the optimistic reorder. */
export function applyColumnOrder(board: Board, order: string[]): Board {
  const byId = new Map(board.columns.map((column) => [column.id, column]));
  return { ...board, columns: order.flatMap((id) => byId.get(id) ?? []) };
}

/** Key for a card added at the bottom of a column, the way the API places it. */
export function bottomPosition(board: Board, columnId: string): string {
  const last = board.cards
    .filter((card) => card.columnId === columnId)
    .sort(byPosition)
    .at(-1);
  return generateKeyBetween(last?.position ?? null, null);
}

/** A card shown before the server has answered: number 0 until it gets its own (RIZ-106). */
export function pendingCard(
  board: Board,
  input: { tempId: string; columnId: string; title: string },
): CardSummary {
  return {
    id: input.tempId,
    number: 0,
    columnId: input.columnId,
    title: input.title,
    priority: "none",
    dueDate: null,
    position: bottomPosition(board, input.columnId),
    labelIds: [],
    checklist: { done: 0, total: 0 },
    documentCount: 0,
    excerpt: "",
  };
}

/** The neighbours for moving a card to the bottom of `columnId`. */
export function moveToBottom(board: Board, cardId: string, columnId: string): Move {
  const last = board.cards
    .filter((card) => card.columnId === columnId && card.id !== cardId)
    .sort(byPosition)
    .at(-1);
  return { cardId, columnId, afterId: last?.id ?? null, beforeId: null };
}
