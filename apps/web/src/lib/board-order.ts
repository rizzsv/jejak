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
