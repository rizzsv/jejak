import { card, createId, progressCommit, project } from "@vaaleant/db";
import { PROGRESS_EDIT_WINDOW_MS } from "@vaaleant/shared";
import type { ProgressCommit, ProgressCommitList } from "@vaaleant/shared";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../app-env";

/*
 * Progress commits (RIZ-121). project.last_commit_at always equals the newest commit's time:
 * it is written in the same D1 batch (one transaction) as every insert and delete.
 */

export interface CommitCursor {
  createdAt: number;
  id: string;
}

const cursorSchema = z.string().transform((value, ctx): CommitCursor => {
  const [at, id] = value.split("~");
  const createdAt = Number(at);
  if (!Number.isSafeInteger(createdAt) || !id) {
    ctx.addIssue({ code: "custom", message: "Invalid cursor." });
    return z.NEVER;
  }
  return { createdAt, id };
});
export const commitCursorSchema = cursorSchema;

function encodeCursor(cursor: CommitCursor): string {
  return `${String(cursor.createdAt)}~${cursor.id}`;
}

const commitColumns = {
  id: progressCommit.id,
  done: progressCommit.done,
  lastPosition: progressCommit.lastPosition,
  nextStep: progressCommit.nextStep,
  blocker: progressCommit.blocker,
  createdAt: progressCommit.createdAt,
  cardId: card.id,
  cardNumber: card.number,
  cardTitle: card.title,
};

type CommitRow = {
  id: string;
  done: string;
  lastPosition: string;
  nextStep: string;
  blocker: string | null;
  createdAt: Date;
  cardId: string | null;
  cardNumber: number | null;
  cardTitle: string | null;
};

function toCommit(row: CommitRow): ProgressCommit {
  return {
    id: row.id,
    done: row.done,
    lastPosition: row.lastPosition,
    nextStep: row.nextStep,
    blocker: row.blocker,
    card:
      row.cardId !== null && row.cardNumber !== null && row.cardTitle !== null
        ? { id: row.cardId, number: row.cardNumber, title: row.cardTitle }
        : null,
    createdAt: row.createdAt.toISOString(),
    editableUntil: new Date(row.createdAt.getTime() + PROGRESS_EDIT_WINDOW_MS).toISOString(),
  };
}

function selectCommits(db: Database) {
  return db
    .select(commitColumns)
    .from(progressCommit)
    .leftJoin(card, eq(card.id, progressCommit.cardId));
}

export async function listCommits(
  db: Database,
  projectId: string,
  query: { limit: number; cursor?: CommitCursor | undefined },
): Promise<ProgressCommitList> {
  const after = query.cursor;
  const rows = await selectCommits(db)
    .where(
      and(
        eq(progressCommit.projectId, projectId),
        after === undefined
          ? undefined
          : or(
              lt(progressCommit.createdAt, new Date(after.createdAt)),
              and(
                eq(progressCommit.createdAt, new Date(after.createdAt)),
                lt(progressCommit.id, after.id),
              ),
            ),
      ),
    )
    .orderBy(desc(progressCommit.createdAt), desc(progressCommit.id))
    .limit(query.limit + 1);
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(toCommit),
    nextCursor:
      rows.length > query.limit && last !== undefined
        ? encodeCursor({ createdAt: last.createdAt.getTime(), id: last.id })
        : null,
  };
}

/** Newest commit only, one indexed query (banner and resume, RIZ-124). */
export async function latestCommit(db: Database, projectId: string) {
  const [row] = await selectCommits(db)
    .where(eq(progressCommit.projectId, projectId))
    .orderBy(desc(progressCommit.createdAt), desc(progressCommit.id))
    .limit(1);
  return row === undefined ? null : toCommit(row);
}

async function getCommit(db: Database, projectId: string, id: string) {
  const [row] = await selectCommits(db)
    .where(and(eq(progressCommit.projectId, projectId), eq(progressCommit.id, id)))
    .limit(1);
  return row === undefined ? null : toCommit(row);
}

/** True when the card exists in this project. Cards of other projects are rejected (RIZ-121). */
export async function cardInProject(db: Database, projectId: string, cardId: string) {
  const found = await db.query.card.findFirst({
    columns: { id: true },
    where: and(eq(card.id, cardId), eq(card.projectId, projectId)),
  });
  return found !== undefined;
}

/** SQL for the newest commit time of a project, used to keep last_commit_at exact. */
function newestCommitAt(projectId: string) {
  return sql`(SELECT max(${progressCommit.createdAt}) FROM ${progressCommit} WHERE ${progressCommit.projectId} = ${projectId})`;
}

export async function createCommit(
  db: Database,
  projectId: string,
  input: {
    done: string;
    lastPosition: string;
    nextStep: string;
    blocker: string | null;
    cardId: string | null;
  },
) {
  const id = createId();
  const createdAt = new Date();
  await db.batch([
    db.insert(progressCommit).values({ id, projectId, createdAt, ...input }),
    db
      .update(project)
      .set({ lastCommitAt: sql`${newestCommitAt(projectId)}` })
      .where(eq(project.id, projectId)),
  ]);
  const created = await getCommit(db, projectId, id);
  if (created === null) throw new Error("commit insert returned no row");
  return created;
}

export type EditResult<T> =
  { kind: "ok"; value: T } | { kind: "not_found" } | { kind: "locked" } | { kind: "invalid_card" };

async function editableCommit(db: Database, projectId: string, id: string, now: number) {
  const found = await db.query.progressCommit.findFirst({
    columns: { id: true, createdAt: true },
    where: and(eq(progressCommit.id, id), eq(progressCommit.projectId, projectId)),
  });
  if (found === undefined) return "not_found" as const;
  if (now - found.createdAt.getTime() > PROGRESS_EDIT_WINDOW_MS) return "locked" as const;
  return "ok" as const;
}

export async function updateCommit(
  db: Database,
  projectId: string,
  id: string,
  patch: {
    done?: string | undefined;
    lastPosition?: string | undefined;
    nextStep?: string | undefined;
    blocker?: string | null | undefined;
    cardId?: string | null | undefined;
  },
  now = Date.now(),
): Promise<EditResult<ProgressCommit>> {
  const state = await editableCommit(db, projectId, id, now);
  if (state !== "ok") return { kind: state };
  if (patch.cardId && !(await cardInProject(db, projectId, patch.cardId))) {
    return { kind: "invalid_card" };
  }
  const values = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined),
  );
  if (Object.keys(values).length > 0) {
    await db
      .update(progressCommit)
      .set(values)
      .where(and(eq(progressCommit.id, id), eq(progressCommit.projectId, projectId)));
  }
  const updated = await getCommit(db, projectId, id);
  return updated === null ? { kind: "not_found" } : { kind: "ok", value: updated };
}

export async function deleteCommit(
  db: Database,
  projectId: string,
  id: string,
  now = Date.now(),
): Promise<EditResult<null>> {
  const state = await editableCommit(db, projectId, id, now);
  if (state !== "ok") return { kind: state };
  await db.batch([
    db
      .delete(progressCommit)
      .where(and(eq(progressCommit.id, id), eq(progressCommit.projectId, projectId))),
    db
      .update(project)
      .set({ lastCommitAt: sql`${newestCommitAt(projectId)}` })
      .where(eq(project.id, projectId)),
  ]);
  return { kind: "ok", value: null };
}
