import { boardColumn, createId, project } from "@vaaleant/db";
import type { ProjectRow } from "@vaaleant/db";
import { DEFAULT_COLUMN_NAMES, suggestProjectKey } from "@vaaleant/shared";
import type { Project, ProjectListResponse, ProjectStatus, TagColor } from "@vaaleant/shared";
import { and, desc, eq, getTableColumns, isNull, lt, or, sql } from "drizzle-orm";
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

const projectColumns = { ...getTableColumns(project), lastNextStep };

function toProject(row: ProjectRow & { lastNextStep: string | null }): Project {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    color: row.color,
    status: row.status,
    lastCommitAt: row.lastCommitAt?.toISOString() ?? null,
    lastNextStep: row.lastNextStep,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Rows after `cursor` in the order last_commit_at DESC (NULLs last), id DESC. */
function afterCursor(cursor: ProjectCursor) {
  if (cursor.lastCommitAt === null) {
    return and(isNull(project.lastCommitAt), lt(project.id, cursor.id));
  }
  const at = new Date(cursor.lastCommitAt);
  return or(
    lt(project.lastCommitAt, at),
    and(eq(project.lastCommitAt, at), lt(project.id, cursor.id)),
    isNull(project.lastCommitAt),
  );
}

export async function listProjects(
  db: Database,
  userId: string,
  query: { status: ProjectStatus; limit: number; cursor?: ProjectCursor | undefined },
): Promise<ProjectListResponse> {
  const rows = await db
    .select(projectColumns)
    .from(project)
    .where(
      and(
        eq(project.userId, userId),
        eq(project.status, query.status),
        query.cursor === undefined ? undefined : afterCursor(query.cursor),
      ),
    )
    .orderBy(desc(project.lastCommitAt), desc(project.id))
    .limit(query.limit + 1);

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const hasMore = rows.length > query.limit;
  return {
    items: page.map(toProject),
    nextCursor:
      hasMore && last !== undefined
        ? encodeProjectCursor({ lastCommitAt: last.lastCommitAt?.getTime() ?? null, id: last.id })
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
  input: { name: string; key?: string | undefined; color: TagColor },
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
      db.insert(project).values({ id, userId, key, name: input.name, color: input.color }),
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
