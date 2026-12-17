import { boardColumn, createId, project } from "@vaaleant/db";
import type { ProjectRow } from "@vaaleant/db";
import { DEFAULT_COLUMN_NAMES, suggestProjectKey } from "@vaaleant/shared";
import type {
  Project,
  ProjectListResponse,
  ProjectSort,
  ProjectStatus,
  TagColor,
} from "@vaaleant/shared";
import { and, asc, desc, eq, getTableColumns, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import type { Database } from "../app-env";
import { encodeProjectCursor } from "./project-cursor";
import type { ProjectCursor } from "./project-cursor";

/*
 * Data access for projects. Every function takes the signed-in user's id and filters on
 * project.user_id in the same query (RIZ-88), so a route cannot forget the ownership check.
 */

/** Next step of the newest commit, as a correlated subquery: no extra query per project (RIZ-95). */
// Written as plain SQL on purpose: in a single-table select Drizzle renders column references
// without their table name, which would turn "project"."id" into the commit's own id.
const lastNextStep = sql<string | null>`(
  SELECT pc.next_step FROM progress_commit pc
  WHERE pc.project_id = "project"."id"
  ORDER BY pc.created_at DESC, pc.id DESC LIMIT 1
)`.as("last_next_step");

/**
 * Open cards in the column named "In progress" (one of the five default columns), counted in the
 * same query as the list (RIZ-95, DECISIONS #81). A renamed column no longer counts.
 */
const inProgressCount = sql<number>`(
  SELECT count(*) FROM card c
  JOIN board_column bc ON bc.id = c.column_id
  WHERE c.project_id = "project"."id" AND c.archived_at IS NULL AND lower(bc.name) = 'in progress'
)`
  .mapWith(Number)
  .as("in_progress_count");

const projectColumns = { ...getTableColumns(project), lastNextStep, inProgressCount };

type ProjectWithExtras = ProjectRow & { lastNextStep: string | null; inProgressCount: number };

function toProject(row: ProjectWithExtras): Project {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    color: row.color,
    status: row.status,
    lastCommitAt: row.lastCommitAt?.toISOString() ?? null,
    lastNextStep: row.lastNextStep,
    inProgressCount: row.inProgressCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const lowerName = sql<string>`lower(${project.name})`;
// The cursor keeps SQLite's own lower(), which only folds ASCII; JavaScript's toLowerCase() folds
// more ("Ä" to "ä"), and a cursor built with it would skip or repeat rows on the next page.
const sortName = sql<string>`lower(${project.name})`.as("sort_name");

/** ORDER BY for each dashboard order; every order ends on id so pages never overlap. */
const ORDER_BY: Record<ProjectSort, SQL[]> = {
  // DESC puts NULL last in SQLite, so projects without a commit come after the others.
  recent: [desc(project.lastCommitAt), desc(project.updatedAt), desc(project.id)],
  name: [asc(lowerName), asc(project.id)],
  updated: [desc(project.updatedAt), desc(project.id)],
};

/** Rows after `cursor` in the cursor's own order. */
function afterCursor(cursor: ProjectCursor): SQL | undefined {
  const updatedAt = new Date(cursor.updatedAt);
  const afterUpdated = or(
    lt(project.updatedAt, updatedAt),
    and(eq(project.updatedAt, updatedAt), lt(project.id, cursor.id)),
  );
  switch (cursor.sort) {
    case "name":
      return or(
        gt(lowerName, cursor.name),
        and(eq(lowerName, cursor.name), gt(project.id, cursor.id)),
      );
    case "updated":
      return afterUpdated;
    case "recent": {
      if (cursor.lastCommitAt === null) return and(isNull(project.lastCommitAt), afterUpdated);
      const at = new Date(cursor.lastCommitAt);
      return or(
        lt(project.lastCommitAt, at),
        and(eq(project.lastCommitAt, at), afterUpdated),
        isNull(project.lastCommitAt),
      );
    }
  }
}

export async function listProjects(
  db: Database,
  userId: string,
  query: {
    status: ProjectStatus;
    sort: ProjectSort;
    limit: number;
    cursor?: ProjectCursor | undefined;
  },
): Promise<ProjectListResponse | { kind: "cursor_mismatch" }> {
  if (query.cursor !== undefined && query.cursor.sort !== query.sort) {
    return { kind: "cursor_mismatch" };
  }
  const rows = await db
    .select({ ...projectColumns, sortName })
    .from(project)
    .where(
      and(
        eq(project.userId, userId),
        eq(project.status, query.status),
        query.cursor === undefined ? undefined : afterCursor(query.cursor),
      ),
    )
    .orderBy(...ORDER_BY[query.sort])
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const hasMore = rows.length > query.limit;
  return {
    items: page.map(toProject),
    nextCursor:
      hasMore && last !== undefined
        ? encodeProjectCursor({
            sort: query.sort,
            lastCommitAt: last.lastCommitAt?.getTime() ?? null,
            updatedAt: last.updatedAt.getTime(),
            name: last.sortName,
            id: last.id,
          })
        : null,
  };
}

/** Returns null when the key does not exist for this user, including another user's project. */
export async function getProjectByKey(
  db: Database,
  userId: string,
  key: string,
): Promise<Project | null> {
  const [row] = await db
    .select(projectColumns)
    .from(project)
    .where(and(eq(project.userId, userId), eq(project.key, key)))
    .limit(1);
  return row === undefined ? null : toProject(row);
}

export type CreateProjectResult =
  { kind: "ok"; value: Project } | { kind: "key_taken"; key: string } | { kind: "no_key" };

/**
 * Creates a project and its five default columns in one D1 batch (RIZ-92), so a project never
 * exists without a board. The key comes from the input or is suggested from the name.
 */
export async function createProject(
  db: Database,
  userId: string,
  input: {
    name: string;
    key?: string | undefined;
    description?: string | null | undefined;
    color: TagColor;
  },
): Promise<CreateProjectResult> {
  const key = input.key ?? suggestProjectKey(input.name);
  if (key === null) return { kind: "no_key" };
  const taken = await db.query.project.findFirst({
    columns: { id: true },
    where: and(eq(project.userId, userId), eq(project.key, key)),
  });
  if (taken !== undefined) return { kind: "key_taken", key };

  const id = createId();
  const positions = generateNKeysBetween(null, null, DEFAULT_COLUMN_NAMES.length);
  try {
    await db.batch([
      db.insert(project).values({
        id,
        userId,
        key,
        name: input.name,
        description: input.description ?? null,
        color: input.color,
      }),
      db.insert(boardColumn).values(
        DEFAULT_COLUMN_NAMES.map((name, index) => ({
          projectId: id,
          name,
          position: positions[index] ?? `a${String(index)}`,
        })),
      ),
    ]);
  } catch (error) {
    // Two requests with the same key at once: the unique index decides, the loser gets 409.
    if (String(error).includes("UNIQUE")) return { kind: "key_taken", key };
    throw error;
  }
  const created = await getProjectByKey(db, userId, key);
  if (created === null) throw new Error("project insert returned no row");
  return { kind: "ok", value: created };
}

export type ProjectChangeResult =
  { kind: "ok"; value: Project } | { kind: "not_found" } | { kind: "archived" };

/** Renames, describes or recolors an active project. An archived project is read-only. */
export async function updateProject(
  db: Database,
  userId: string,
  key: string,
  changes: {
    name?: string | undefined;
    description?: string | null | undefined;
    color?: TagColor | undefined;
  },
): Promise<ProjectChangeResult> {
  const updated = await db
    .update(project)
    .set({
      ...(changes.name === undefined ? {} : { name: changes.name }),
      ...(changes.description === undefined ? {} : { description: changes.description }),
      ...(changes.color === undefined ? {} : { color: changes.color }),
      updatedAt: new Date(),
    })
    .where(and(eq(project.userId, userId), eq(project.key, key), eq(project.status, "active")))
    .returning({ id: project.id });
  if (updated.length === 0) {
    const existing = await getProjectByKey(db, userId, key);
    return existing === null ? { kind: "not_found" } : { kind: "archived" };
  }
  return found(db, userId, key);
}

/**
 * Archives or restores a project. Doing it twice is harmless: the second call returns the project
 * as it already is.
 */
export async function setProjectStatus(
  db: Database,
  userId: string,
  key: string,
  status: ProjectStatus,
): Promise<ProjectChangeResult> {
  await db
    .update(project)
    .set({ status, updatedAt: new Date() })
    .where(
      and(
        eq(project.userId, userId),
        eq(project.key, key),
        eq(project.status, status === "active" ? "archived" : "active"),
      ),
    );
  return found(db, userId, key);
}

/**
 * Deletes an archived project; its columns, cards, labels, documents, versions and commits go by
 * cascade. Returns the project id so the caller can remove its files. Active projects are refused:
 * a project is archived first, so deleting is always two deliberate steps (RIZ-92).
 */
export async function deleteArchivedProject(
  db: Database,
  userId: string,
  key: string,
): Promise<{ kind: "ok"; id: string } | { kind: "not_found" } | { kind: "active" }> {
  const [deleted] = await db
    .delete(project)
    .where(and(eq(project.userId, userId), eq(project.key, key), eq(project.status, "archived")))
    .returning({ id: project.id });
  if (deleted !== undefined) return { kind: "ok", id: deleted.id };
  const existing = await getProjectByKey(db, userId, key);
  return existing === null ? { kind: "not_found" } : { kind: "active" };
}

async function found(db: Database, userId: string, key: string): Promise<ProjectChangeResult> {
  const value = await getProjectByKey(db, userId, key);
  return value === null ? { kind: "not_found" } : { kind: "ok", value };
}
