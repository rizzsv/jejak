import {
  boardColumn,
  card,
  cardDocument,
  cardLabel,
  checklistItem,
  createId,
  document,
  label,
  project,
} from "@vaaleant/db";
import type {
  Board,
  CardDetail,
  CardSummary,
  CreateLabelInput,
  Label,
  UpdateCardInput,
} from "@vaaleant/shared";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import type { Database } from "../app-env";

/*
 * Board, cards, labels and checklist (RIZ-99 to RIZ-101). Every function takes the id of a project
 * the caller already proved the user owns (projectScope) and filters on it, so ids from another
 * project are simply "not found".
 */

const EXCERPT_LENGTH = 300;

/** Drops keys whose value is undefined, so a PATCH only writes the fields it was given. */
function definedValues<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/** Cards of a column in board order. Ties (two clients picking one key) stay stable by id. */
const boardOrder = [asc(card.position), asc(card.id)] as const;

/** Columns, cards with label ids and checklist / document counts, and labels: one D1 round trip. */
export async function getBoard(db: Database, projectId: string): Promise<Board> {
  const liveCard = and(eq(card.projectId, projectId), isNull(card.archivedAt));
  const [columns, cards, labels, cardLabels, checklist, documents] = await db.batch([
    db
      .select({ id: boardColumn.id, name: boardColumn.name })
      .from(boardColumn)
      .where(eq(boardColumn.projectId, projectId))
      .orderBy(asc(boardColumn.position), asc(boardColumn.id)),
    db
      .select({
        id: card.id,
        number: card.number,
        columnId: card.columnId,
        title: card.title,
        priority: card.priority,
        dueDate: card.dueDate,
        position: card.position,
        excerpt: sql<string>`coalesce(substr(${card.description}, 1, ${EXCERPT_LENGTH}), '')`,
      })
      .from(card)
      .where(liveCard)
      .orderBy(...boardOrder),
    db
      .select({ id: label.id, name: label.name, color: label.color })
      .from(label)
      .where(eq(label.projectId, projectId))
      .orderBy(asc(label.name)),
    db
      .select({ cardId: cardLabel.cardId, labelId: cardLabel.labelId })
      .from(cardLabel)
      .innerJoin(card, eq(card.id, cardLabel.cardId))
      .where(liveCard),
    db
      .select({
        cardId: checklistItem.cardId,
        total: count(),
        done: sql<number>`sum(case when ${checklistItem.done} then 1 else 0 end)`,
      })
      .from(checklistItem)
      .innerJoin(card, eq(card.id, checklistItem.cardId))
      .where(liveCard)
      .groupBy(checklistItem.cardId),
    db
      .select({ cardId: cardDocument.cardId, total: count() })
      .from(cardDocument)
      .innerJoin(card, eq(card.id, cardDocument.cardId))
      .where(liveCard)
      .groupBy(cardDocument.cardId),
  ]);

  const labelsByCard = new Map<string, string[]>();
  for (const row of cardLabels) {
    const list = labelsByCard.get(row.cardId) ?? [];
    list.push(row.labelId);
    labelsByCard.set(row.cardId, list);
  }
  const checklistByCard = new Map(checklist.map((row) => [row.cardId, row]));
  const documentsByCard = new Map(documents.map((row) => [row.cardId, row.total]));
  const firstColumn = columns[0]?.id ?? "";

  return {
    columns,
    labels,
    cards: cards.map((row): CardSummary => ({
      ...row,
      // A card whose column was removed shows in the first column until it is moved.
      columnId: row.columnId ?? firstColumn,
      labelIds: labelsByCard.get(row.id) ?? [],
      checklist: {
        done: checklistByCard.get(row.id)?.done ?? 0,
        total: checklistByCard.get(row.id)?.total ?? 0,
      },
      documentCount: documentsByCard.get(row.id) ?? 0,
    })),
  };
}

async function columnInProject(db: Database, projectId: string, columnId: string) {
  const found = await db.query.boardColumn.findFirst({
    columns: { id: true },
    where: and(eq(boardColumn.id, columnId), eq(boardColumn.projectId, projectId)),
  });
  return found !== undefined;
}

async function liveCardByNumber(db: Database, projectId: string, number: number) {
  return db.query.card.findFirst({
    where: and(eq(card.projectId, projectId), eq(card.number, number), isNull(card.archivedAt)),
  });
}

export async function getCardDetail(
  db: Database,
  projectId: string,
  number: number,
): Promise<CardDetail | null> {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return null;
  const [labels, items, documents, firstColumn] = await db.batch([
    db.select({ labelId: cardLabel.labelId }).from(cardLabel).where(eq(cardLabel.cardId, row.id)),
    db
      .select({ id: checklistItem.id, text: checklistItem.text, done: checklistItem.done })
      .from(checklistItem)
      .where(eq(checklistItem.cardId, row.id))
      .orderBy(asc(checklistItem.position), asc(checklistItem.id)),
    db
      .select({ id: document.id, title: document.title, type: document.type })
      .from(cardDocument)
      .innerJoin(document, eq(document.id, cardDocument.documentId))
      .where(and(eq(cardDocument.cardId, row.id), eq(document.projectId, projectId)))
      .orderBy(asc(document.title)),
    db
      .select({ id: boardColumn.id })
      .from(boardColumn)
      .where(eq(boardColumn.projectId, projectId))
      .orderBy(asc(boardColumn.position))
      .limit(1),
  ]);
  return {
    id: row.id,
    number: row.number,
    columnId: row.columnId ?? firstColumn[0]?.id ?? "",
    title: row.title,
    priority: row.priority,
    dueDate: row.dueDate,
    position: row.position,
    description: row.description,
    excerpt: (row.description ?? "").slice(0, EXCERPT_LENGTH),
    labelIds: labels.map((item) => item.labelId),
    checklist: { done: items.filter((item) => item.done).length, total: items.length },
    checklistItems: items,
    documents,
    documentCount: documents.length,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type CardResult<T> =
  { kind: "ok"; value: T } | { kind: "not_found" | "invalid"; field?: string; message?: string };

/**
 * New card at the bottom of a column. The number comes from project.card_seq, incremented in the
 * same batch (one transaction), so two cards created at once never share a number (RIZ-100).
 */
export async function createCard(
  db: Database,
  projectId: string,
  input: { columnId: string; title: string },
): Promise<CardResult<CardDetail>> {
  if (!(await columnInProject(db, projectId, input.columnId))) {
    return { kind: "invalid", field: "columnId", message: "Kolom tidak ada di project ini." };
  }
  const [last] = await db
    .select({ position: card.position })
    .from(card)
    .where(and(eq(card.projectId, projectId), eq(card.columnId, input.columnId)))
    .orderBy(desc(card.position), desc(card.id))
    .limit(1);
  const position = generateKeyBetween(last?.position ?? null, null);
  const id = createId();
  const now = Date.now();
  await db.batch([
    db
      .update(project)
      .set({ cardSeq: sql`${project.cardSeq} + 1` })
      .where(eq(project.id, projectId)),
    db.insert(card).values({
      id,
      projectId,
      columnId: input.columnId,
      // Read after the increment above, inside the same transaction.
      number: sql`(SELECT card_seq FROM project WHERE id = ${projectId})`,
      title: input.title,
      position,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    }),
  ]);
  const created = await db.query.card.findFirst({
    columns: { number: true },
    where: eq(card.id, id),
  });
  if (created === undefined) throw new Error("card insert returned no row");
  const detail = await getCardDetail(db, projectId, created.number);
  if (detail === null) throw new Error("created card not found");
  return { kind: "ok", value: detail };
}

async function idsInProject(
  db: Database,
  table: typeof label | typeof document,
  projectId: string,
  ids: string[],
) {
  if (ids.length === 0) return true;
  const unique = [...new Set(ids)];
  const [row] = await db
    .select({ total: count() })
    .from(table)
    .where(and(eq(table.projectId, projectId), inArray(table.id, unique)));
  return row?.total === unique.length;
}

export async function updateCard(
  db: Database,
  projectId: string,
  number: number,
  patch: UpdateCardInput,
): Promise<CardResult<CardDetail>> {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return { kind: "not_found" };
  const { labelIds, documentIds, ...fields } = patch;
  if (labelIds !== undefined && !(await idsInProject(db, label, projectId, labelIds))) {
    return { kind: "invalid", field: "labelIds", message: "Label tidak ada di project ini." };
  }
  if (documentIds !== undefined && !(await idsInProject(db, document, projectId, documentIds))) {
    return { kind: "invalid", field: "documentIds", message: "Dokumen tidak ada di project ini." };
  }

  const values = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
  const statements = [
    db
      .update(card)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(card.id, row.id), eq(card.projectId, projectId))),
  ];
  const writes: Parameters<Database["batch"]>[0][number][] = [...statements];
  if (labelIds !== undefined) {
    writes.push(db.delete(cardLabel).where(eq(cardLabel.cardId, row.id)));
    const unique = [...new Set(labelIds)];
    if (unique.length > 0) {
      writes.push(
        db.insert(cardLabel).values(unique.map((labelId) => ({ cardId: row.id, labelId }))),
      );
    }
  }
  if (documentIds !== undefined) {
    writes.push(db.delete(cardDocument).where(eq(cardDocument.cardId, row.id)));
    const unique = [...new Set(documentIds)];
    if (unique.length > 0) {
      writes.push(
        db
          .insert(cardDocument)
          .values(unique.map((documentId) => ({ cardId: row.id, documentId }))),
      );
    }
  }
  await db.batch(writes as [(typeof writes)[number], ...(typeof writes)[number][]]);
  const detail = await getCardDetail(db, projectId, number);
  return detail === null ? { kind: "not_found" } : { kind: "ok", value: detail };
}

/**
 * Moves a card between two neighbours of the target column. The server computes the new
 * fractional key, and the move writes exactly one row (RIZ-100, ADR 0005).
 */
export async function moveCard(
  db: Database,
  projectId: string,
  number: number,
  input: { columnId: string; afterId: string | null; beforeId: string | null },
): Promise<CardResult<{ columnId: string; position: string }>> {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return { kind: "not_found" };
  if (!(await columnInProject(db, projectId, input.columnId))) {
    return { kind: "invalid", field: "columnId", message: "Kolom tidak ada di project ini." };
  }
  const neighbourIds = [input.afterId, input.beforeId].filter((id): id is string => id !== null);
  if (neighbourIds.includes(row.id)) {
    return {
      kind: "invalid",
      field: "afterId",
      message: "Card tidak bisa jadi tetangganya sendiri.",
    };
  }
  const neighbours =
    neighbourIds.length === 0
      ? []
      : await db
          .select({ id: card.id, position: card.position })
          .from(card)
          .where(
            and(
              eq(card.projectId, projectId),
              eq(card.columnId, input.columnId),
              isNull(card.archivedAt),
              inArray(card.id, neighbourIds),
            ),
          );
  const after = neighbours.find((item) => item.id === input.afterId);
  const before = neighbours.find((item) => item.id === input.beforeId);
  if ((input.afterId !== null && !after) || (input.beforeId !== null && !before)) {
    return { kind: "invalid", field: "afterId", message: "Card tetangga tidak ada di kolom ini." };
  }
  const low = after?.position ?? null;
  const high = before?.position ?? null;
  // Equal keys can only come from two clients writing at once; place it just after the lower one.
  const position =
    low !== null && high !== null && low >= high
      ? generateKeyBetween(low, null)
      : generateKeyBetween(low, high);
  await db
    .update(card)
    .set({ columnId: input.columnId, position, updatedAt: new Date() })
    .where(and(eq(card.id, row.id), eq(card.projectId, projectId)));
  return { kind: "ok", value: { columnId: input.columnId, position } };
}

/** Archived cards leave the board; their commits and links stay (RIZ-100). */
export async function archiveCard(db: Database, projectId: string, number: number) {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return false;
  await db
    .update(card)
    .set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(card.id, row.id), eq(card.projectId, projectId)));
  return true;
}

export async function deleteCard(db: Database, projectId: string, number: number) {
  const deleted = await db
    .delete(card)
    .where(and(eq(card.projectId, projectId), eq(card.number, number)))
    .returning({ id: card.id });
  return deleted.length > 0;
}

/* Labels */

export async function createLabel(
  db: Database,
  projectId: string,
  input: CreateLabelInput,
): Promise<Label | "conflict"> {
  const [created] = await db
    .insert(label)
    .values({ projectId, ...input })
    .onConflictDoNothing()
    .returning({ id: label.id, name: label.name, color: label.color });
  return created ?? "conflict";
}

export async function updateLabel(
  db: Database,
  projectId: string,
  id: string,
  patch: { name?: string | undefined; color?: CreateLabelInput["color"] | undefined },
): Promise<Label | "not_found" | "conflict"> {
  const existing = await db.query.label.findFirst({
    where: and(eq(label.id, id), eq(label.projectId, projectId)),
  });
  if (existing === undefined) return "not_found";
  if (patch.name !== undefined && patch.name !== existing.name) {
    const taken = await db.query.label.findFirst({
      columns: { id: true },
      where: and(eq(label.projectId, projectId), eq(label.name, patch.name)),
    });
    if (taken !== undefined) return "conflict";
  }
  const values = definedValues(patch);
  if (Object.keys(values).length === 0) {
    return { id: existing.id, name: existing.name, color: existing.color };
  }
  const [updated] = await db
    .update(label)
    .set(values)
    .where(and(eq(label.id, id), eq(label.projectId, projectId)))
    .returning({ id: label.id, name: label.name, color: label.color });
  return updated ?? "not_found";
}

export async function deleteLabel(db: Database, projectId: string, id: string) {
  const deleted = await db
    .delete(label)
    .where(and(eq(label.id, id), eq(label.projectId, projectId)))
    .returning({ id: label.id });
  return deleted.length > 0;
}

/* Checklist: items are reached through a live card of this project. */

export async function addChecklistItem(
  db: Database,
  projectId: string,
  number: number,
  text: string,
) {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return null;
  const [last] = await db
    .select({ position: checklistItem.position })
    .from(checklistItem)
    .where(eq(checklistItem.cardId, row.id))
    .orderBy(desc(checklistItem.position))
    .limit(1);
  const [created] = await db
    .insert(checklistItem)
    .values({ cardId: row.id, text, position: generateKeyBetween(last?.position ?? null, null) })
    .returning({ id: checklistItem.id, text: checklistItem.text, done: checklistItem.done });
  return created ?? null;
}

async function checklistItemOfCard(db: Database, projectId: string, number: number, id: string) {
  const row = await liveCardByNumber(db, projectId, number);
  if (row === undefined) return null;
  const item = await db.query.checklistItem.findFirst({
    columns: { id: true },
    where: and(eq(checklistItem.id, id), eq(checklistItem.cardId, row.id)),
  });
  return item === undefined ? null : row.id;
}

export async function updateChecklistItem(
  db: Database,
  projectId: string,
  number: number,
  id: string,
  patch: { text?: string | undefined; done?: boolean | undefined },
) {
  const cardId = await checklistItemOfCard(db, projectId, number, id);
  if (cardId === null) return null;
  const values = definedValues(patch);
  if (Object.keys(values).length === 0) return null;
  const [updated] = await db
    .update(checklistItem)
    .set(values)
    .where(and(eq(checklistItem.id, id), eq(checklistItem.cardId, cardId)))
    .returning({ id: checklistItem.id, text: checklistItem.text, done: checklistItem.done });
  return updated ?? null;
}

export async function deleteChecklistItem(
  db: Database,
  projectId: string,
  number: number,
  id: string,
) {
  const cardId = await checklistItemOfCard(db, projectId, number, id);
  if (cardId === null) return false;
  await db
    .delete(checklistItem)
    .where(and(eq(checklistItem.id, id), eq(checklistItem.cardId, cardId)));
  return true;
}
