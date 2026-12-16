import {
  boardColumn,
  card,
  cardDocument,
  createId,
  document,
  documentVersion,
  user,
} from "@vaaleant/db";
import { VERSION_INTERVAL_MS, VERSION_KEEP } from "@vaaleant/shared";
import type {
  DocumentDetail,
  DocumentFormat,
  DocumentSummary,
  DocumentType,
  DocumentVersion,
  DocumentVersionSummary,
} from "@vaaleant/shared";
import { and, asc, desc, eq, isNull, notInArray, sql } from "drizzle-orm";
import type { Database } from "../app-env";

/*
 * Documents and their version history (RIZ-110, RIZ-111). Every query filters on the project id
 * proved by projectScope; versions are reached through a document of that project.
 */

const summaryColumns = {
  id: document.id,
  type: document.type,
  title: document.title,
  format: document.format,
  updatedAt: document.updatedAt,
};

function toSummary(row: {
  id: string;
  type: DocumentType;
  title: string;
  format: DocumentSummary["format"];
  updatedAt: Date;
}): DocumentSummary {
  return { ...row, updatedAt: row.updatedAt.toISOString() };
}

export async function listDocuments(db: Database, projectId: string, type?: DocumentType) {
  const rows = await db
    .select(summaryColumns)
    .from(document)
    .where(
      and(
        eq(document.projectId, projectId),
        type === undefined ? undefined : eq(document.type, type),
      ),
    )
    .orderBy(desc(document.updatedAt), desc(document.id));
  return { items: rows.map(toSummary) };
}

export async function getDocument(
  db: Database,
  projectId: string,
  id: string,
): Promise<DocumentDetail | null> {
  const row = await db.query.document.findFirst({
    where: and(eq(document.id, id), eq(document.projectId, projectId)),
  });
  if (row === undefined) return null;
  const cards = await db
    .select({
      id: card.id,
      number: card.number,
      title: card.title,
      columnName: boardColumn.name,
    })
    .from(cardDocument)
    .innerJoin(card, eq(card.id, cardDocument.cardId))
    .leftJoin(boardColumn, eq(boardColumn.id, card.columnId))
    .where(
      and(
        eq(cardDocument.documentId, row.id),
        eq(card.projectId, projectId),
        isNull(card.archivedAt),
      ),
    )
    .orderBy(asc(card.number));
  return {
    ...toSummary(row),
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    cards,
  };
}

export async function createDocument(
  db: Database,
  projectId: string,
  input: { type: DocumentType; title: string; format: DocumentFormat },
) {
  const [created] = await db
    .insert(document)
    .values({ projectId, type: input.type, title: input.title, format: input.format })
    .returning({ id: document.id });
  if (created === undefined) throw new Error("document insert returned no row");
  const detail = await getDocument(db, projectId, created.id);
  if (detail === null) throw new Error("created document not found");
  return detail;
}

/** Keeps the newest VERSION_KEEP versions of a document (RIZ-111). */
function pruneVersions(db: Database, documentId: string) {
  const kept = db
    .select({ id: documentVersion.id })
    .from(documentVersion)
    .where(eq(documentVersion.documentId, documentId))
    .orderBy(desc(documentVersion.createdAt), desc(documentVersion.id))
    .limit(VERSION_KEEP);
  return db
    .delete(documentVersion)
    .where(and(eq(documentVersion.documentId, documentId), notInArray(documentVersion.id, kept)));
}

/** Snapshot of the document's current content as a version, written by `authorId`. */
function snapshot(db: Database, documentId: string, authorId: string, at: number) {
  return db.insert(documentVersion).values({
    id: createId(),
    documentId,
    authorId,
    format: sql`(SELECT format FROM document WHERE id = ${documentId})`,
    content: sql`(SELECT content FROM document WHERE id = ${documentId})`,
    createdAt: new Date(at),
  });
}

export type UpdateResult =
  | { kind: "ok"; value: DocumentDetail }
  | { kind: "not_found" }
  | { kind: "conflict"; current: DocumentDetail };

/**
 * Saves title and content when the client saw the latest version (`baseUpdatedAt`); otherwise
 * answers conflict and changes nothing, so a stale tab never overwrites newer text (RIZ-110).
 * Before content changes, the previous content becomes a version, at most once per 10 minutes.
 */
export async function updateDocument(
  db: Database,
  projectId: string,
  id: string,
  authorId: string,
  input: { title?: string | undefined; content?: string | undefined; baseUpdatedAt: string },
  now = Date.now(),
): Promise<UpdateResult> {
  const row = await db.query.document.findFirst({
    columns: { id: true, content: true, updatedAt: true },
    where: and(eq(document.id, id), eq(document.projectId, projectId)),
  });
  if (row === undefined) return { kind: "not_found" };
  const base = new Date(input.baseUpdatedAt).getTime();
  if (row.updatedAt.getTime() !== base) {
    const current = await getDocument(db, projectId, id);
    return current === null ? { kind: "not_found" } : { kind: "conflict", current };
  }

  const contentChanges = input.content !== undefined && input.content !== row.content;
  const [latest] = contentChanges
    ? await db
        .select({ createdAt: documentVersion.createdAt })
        .from(documentVersion)
        .where(eq(documentVersion.documentId, id))
        .orderBy(desc(documentVersion.createdAt))
        .limit(1)
    : [];
  const needsVersion =
    contentChanges &&
    (latest === undefined || now - latest.createdAt.getTime() >= VERSION_INTERVAL_MS);

  const values: { title?: string; content?: string; updatedAt: Date } = {
    updatedAt: new Date(now),
  };
  if (input.title !== undefined) values.title = input.title;
  if (input.content !== undefined) values.content = input.content;
  const update = db
    .update(document)
    .set(values)
    .where(
      and(
        eq(document.id, id),
        eq(document.projectId, projectId),
        eq(document.updatedAt, new Date(base)),
      ),
    );
  if (needsVersion) {
    await db.batch([snapshot(db, id, authorId, now), update, pruneVersions(db, id)]);
  } else {
    await update;
  }
  const saved = await getDocument(db, projectId, id);
  return saved === null ? { kind: "not_found" } : { kind: "ok", value: saved };
}

export async function deleteDocument(db: Database, projectId: string, id: string) {
  const deleted = await db
    .delete(document)
    .where(and(eq(document.id, id), eq(document.projectId, projectId)))
    .returning({ id: document.id });
  return deleted.length > 0;
}

async function documentInProject(db: Database, projectId: string, id: string) {
  const found = await db.query.document.findFirst({
    columns: { id: true },
    where: and(eq(document.id, id), eq(document.projectId, projectId)),
  });
  return found !== undefined;
}

export async function listVersions(
  db: Database,
  projectId: string,
  documentId: string,
): Promise<DocumentVersionSummary[] | null> {
  if (!(await documentInProject(db, projectId, documentId))) return null;
  const rows = await db
    .select({ id: documentVersion.id, createdAt: documentVersion.createdAt, authorName: user.name })
    .from(documentVersion)
    .leftJoin(user, eq(user.id, documentVersion.authorId))
    .where(eq(documentVersion.documentId, documentId))
    .orderBy(desc(documentVersion.createdAt), desc(documentVersion.id));
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export async function getVersion(
  db: Database,
  projectId: string,
  documentId: string,
  versionId: string,
): Promise<DocumentVersion | null> {
  const [row] = await db
    .select({
      id: documentVersion.id,
      createdAt: documentVersion.createdAt,
      authorName: user.name,
      format: documentVersion.format,
      content: documentVersion.content,
    })
    .from(documentVersion)
    .innerJoin(document, eq(document.id, documentVersion.documentId))
    .leftJoin(user, eq(user.id, documentVersion.authorId))
    .where(
      and(
        eq(documentVersion.id, versionId),
        eq(documentVersion.documentId, documentId),
        eq(document.projectId, projectId),
      ),
    )
    .limit(1);
  return row === undefined ? null : { ...row, createdAt: row.createdAt.toISOString() };
}

/** "Simpan versi": the current content becomes a version right now. */
export async function saveVersion(
  db: Database,
  projectId: string,
  documentId: string,
  authorId: string,
  now = Date.now(),
) {
  if (!(await documentInProject(db, projectId, documentId))) return false;
  await db.batch([snapshot(db, documentId, authorId, now), pruneVersions(db, documentId)]);
  return true;
}

/**
 * Restores a version. The current content is saved as a version first, in the same batch, so a
 * restore never loses the latest text (RIZ-111).
 */
export async function restoreVersion(
  db: Database,
  projectId: string,
  documentId: string,
  versionId: string,
  authorId: string,
  now = Date.now(),
) {
  const version = await getVersion(db, projectId, documentId, versionId);
  if (version === null) return null;
  await db.batch([
    snapshot(db, documentId, authorId, now),
    db
      .update(document)
      .set({ content: version.content, format: version.format, updatedAt: new Date(now) })
      .where(and(eq(document.id, documentId), eq(document.projectId, projectId))),
    pruneVersions(db, documentId),
  ]);
  return getDocument(db, projectId, documentId);
}
