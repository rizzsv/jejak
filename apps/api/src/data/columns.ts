import { boardColumn, card, cardActivity, createId } from "@vaaleant/db";
import { COLUMN_LIMIT } from "@vaaleant/shared";
import type { BoardColumn, CreateColumnInput, UpdateColumnInput } from "@vaaleant/shared";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import type { Database } from "../app-env";
import { runBatch } from "./batch";

/*
 * Column management (RIZ-99). Like the card functions, every function takes the id of a project
 * the caller already proved the user owns (projectScope) and filters on it.
 */

export type ColumnResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "not_found" }
  | { kind: "invalid" | "conflict"; field: string; message: string };

function columnsOf(db: Database, projectId: string) {
  return db
    .select({ id: boardColumn.id, name: boardColumn.name, position: boardColumn.position })
    .from(boardColumn)
    .where(eq(boardColumn.projectId, projectId))
    .orderBy(asc(boardColumn.position), asc(boardColumn.id));
}

/** Column names are unique per project, ignoring case: the panel and announcements name them. */
function nameTaken(columns: { id: string; name: string }[], name: string, exceptId?: string) {
  const wanted = name.toLocaleLowerCase("id");
  return columns.some(
    (column) => column.id !== exceptId && column.name.toLocaleLowerCase("id") === wanted,
  );
}

const NAME_TAKEN = "Nama kolom sudah dipakai di board ini.";

/** New column at the right end of the board. */
export async function createColumn(
  db: Database,
  projectId: string,
  input: CreateColumnInput,
): Promise<ColumnResult<BoardColumn>> {
  const columns = await columnsOf(db, projectId);
  if (columns.length >= COLUMN_LIMIT) {
    return {
      kind: "conflict",
      field: "name",
      message: `Board ini sudah punya ${String(COLUMN_LIMIT)} kolom, batas maksimal.`,
    };
  }
  if (nameTaken(columns, input.name))
    return { kind: "conflict", field: "name", message: NAME_TAKEN };
  const id = createId();
  await db.insert(boardColumn).values({
    id,
    projectId,
    name: input.name,
    position: generateKeyBetween(columns.at(-1)?.position ?? null, null),
  });
  return { kind: "ok", value: { id, name: input.name } };
}

/**
 * Renames and/or reorders a column. A reorder gets one fractional key between its new
 * neighbours, so it writes one row whatever the board size (ADR 0005).
 */
export async function updateColumn(
  db: Database,
  projectId: string,
  id: string,
  input: UpdateColumnInput,
): Promise<ColumnResult<BoardColumn>> {
  const columns = await columnsOf(db, projectId);
  const target = columns.find((column) => column.id === id);
  if (target === undefined) return { kind: "not_found" };
  if (input.name !== undefined && nameTaken(columns, input.name, id)) {
    return { kind: "conflict", field: "name", message: NAME_TAKEN };
  }

  let position: string | undefined;
  if (input.afterId !== undefined && input.beforeId !== undefined) {
    const neighbourIds = [input.afterId, input.beforeId].filter((value) => value !== null);
    if (neighbourIds.includes(id)) {
      return {
        kind: "invalid",
        field: "afterId",
        message: "Kolom tidak bisa jadi tetangganya sendiri.",
      };
    }
    const after = columns.find((column) => column.id === input.afterId);
    const before = columns.find((column) => column.id === input.beforeId);
    if ((input.afterId !== null && !after) || (input.beforeId !== null && !before)) {
      return {
        kind: "invalid",
        field: "afterId",
        message: "Kolom tetangga tidak ada di board ini.",
      };
    }
    const low = after?.position ?? null;
    const high = before?.position ?? null;
    // Equal or crossed keys only come from two writers at once; land just after the left one.
    position =
      low !== null && high !== null && low >= high
        ? generateKeyBetween(low, null)
        : generateKeyBetween(low, high);
  }

  const values = {
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(position === undefined ? {} : { position }),
  };
  const [updated] = await db
    .update(boardColumn)
    .set(values)
    .where(and(eq(boardColumn.id, id), eq(boardColumn.projectId, projectId)))
    .returning({ id: boardColumn.id, name: boardColumn.name });
  return updated === undefined ? { kind: "not_found" } : { kind: "ok", value: updated };
}

/**
 * Deletes a column. Cards still in it go to the bottom of `moveCardsTo`, in their order, and the
 * moves are recorded as card activity, all in one batch with the delete. Without `moveCardsTo`
 * a column with cards (archived ones too) is refused, and so is the last column of a board.
 * Both rules are also part of the DELETE statement itself, so a card created or a column deleted
 * at the same moment cannot slip past them.
 */
export async function deleteColumn(
  db: Database,
  projectId: string,
  id: string,
  moveCardsTo: string | undefined,
): Promise<ColumnResult<{ movedCards: number }>> {
  const columns = await columnsOf(db, projectId);
  const target = columns.find((column) => column.id === id);
  if (target === undefined) return { kind: "not_found" };
  if (columns.length <= 1) return lastColumn();

  const cards = await db
    .select({ id: card.id, archivedAt: card.archivedAt })
    .from(card)
    .where(and(eq(card.projectId, projectId), eq(card.columnId, id)))
    .orderBy(asc(card.position), asc(card.id));

  const destination =
    moveCardsTo === undefined ? undefined : columns.find((column) => column.id === moveCardsTo);
  if (moveCardsTo !== undefined && (destination === undefined || moveCardsTo === id)) {
    return {
      kind: "invalid",
      field: "moveCardsTo",
      message: "Pilih kolom lain di board ini untuk card-nya.",
    };
  }
  if (cards.length > 0 && destination === undefined) return stillHasCards();

  // 1. The guarded delete. It only happens while this is not the last column and, without a
  //    destination, while the column is still empty; the foreign key then sets the column_id of
  //    its cards to NULL. Every statement has a fixed number of parameters (D1 allows 100), so the
  //    batch grows with the cards, never one statement.
  const statements: Parameters<typeof runBatch>[1] = [
    db
      .delete(boardColumn)
      .where(
        and(
          eq(boardColumn.id, id),
          eq(boardColumn.projectId, projectId),
          sql`(SELECT count(*) FROM ${boardColumn} WHERE ${boardColumn.projectId} = ${projectId}) > 1`,
          destination === undefined
            ? sql`NOT EXISTS (SELECT 1 FROM ${card} WHERE ${card.columnId} = ${id})`
            : undefined,
        ),
      )
      .returning({ id: boardColumn.id }),
  ];

  if (destination !== undefined) {
    const [last] = await db
      .select({ position: card.position })
      .from(card)
      .where(and(eq(card.projectId, projectId), eq(card.columnId, destination.id)))
      .orderBy(desc(card.position), desc(card.id))
      .limit(1);
    // One key more than the cards read: the last one is for a card added to the column meanwhile.
    const keys = generateNKeysBetween(last?.position ?? null, null, cards.length + 1);
    const now = new Date();
    cards.forEach((moved, index) => {
      // 2. Only a card the delete just released (column_id NULL) moves, so a refused delete
      //    moves nothing and the whole batch is all or nothing.
      statements.push(
        db
          .update(card)
          .set({ columnId: destination.id, position: keys[index] ?? "", updatedAt: now })
          .where(and(eq(card.id, moved.id), eq(card.projectId, projectId), isNull(card.columnId))),
      );
      if (moved.archivedAt === null) {
        // 3. History for each moved card (RIZ-109), written only if the move above happened.
        statements.push(
          db.insert(cardActivity).select(
            db
              .select({
                id: sql<string>`${createId()}`.as("id"),
                cardId: card.id,
                type: sql<"moved">`'moved'`.as("type"),
                fromValue: sql<string>`${target.name}`.as("from_value"),
                toValue: sql<string>`${destination.name}`.as("to_value"),
                createdAt: sql<number>`${now.getTime()}`.as("created_at"),
              })
              .from(card)
              .where(
                and(
                  eq(card.id, moved.id),
                  eq(card.columnId, destination.id),
                  sql`NOT EXISTS (SELECT 1 FROM ${boardColumn} WHERE ${boardColumn.id} = ${id})`,
                ),
              ),
          ),
        );
      }
    });
    // 4. A card added to the column after the read above was released too; it goes to the end.
    statements.push(
      db
        .update(card)
        .set({
          columnId: destination.id,
          position: keys[cards.length] ?? "",
          updatedAt: now,
        })
        .where(and(eq(card.projectId, projectId), isNull(card.columnId))),
    );
  }

  const results = await runBatch(db, statements);
  const deleted = results[0] as { id: string }[] | undefined;
  if (deleted === undefined || deleted.length === 0) {
    // Lost a race (a card created in the column, or another column deleted, since the read).
    const remaining = await columnsOf(db, projectId);
    if (!remaining.some((column) => column.id === id)) return { kind: "not_found" };
    if (remaining.length <= 1) return lastColumn();
    return stillHasCards();
  }
  return { kind: "ok", value: { movedCards: cards.length } };
}

function lastColumn(): ColumnResult<never> {
  return {
    kind: "conflict",
    field: "id",
    message: "Kolom terakhir tidak bisa dihapus. Board butuh minimal satu kolom.",
  };
}

function stillHasCards(): ColumnResult<never> {
  return {
    kind: "conflict",
    field: "moveCardsTo",
    message: "Kolom ini masih berisi card. Pilih kolom tujuan untuk card-nya.",
  };
}
