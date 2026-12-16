import { project } from "@vaaleant/db";
import type { ProjectRow } from "@vaaleant/db";
import type { Project, ProjectListResponse, ProjectStatus } from "@vaaleant/shared";
import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import type { Database } from "../app-env";
import { encodeProjectCursor } from "./project-cursor";
import type { ProjectCursor } from "./project-cursor";

/*
 * Data access for projects. Every function takes the signed-in user's id and filters on
 * project.user_id in the same query (RIZ-88), so a route cannot forget the ownership check.
 */

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    color: row.color,
    status: row.status,
    lastCommitAt: row.lastCommitAt?.toISOString() ?? null,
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
    .select()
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
  const row = await db.query.project.findFirst({
    where: and(eq(project.userId, userId), eq(project.key, key)),
  });
  return row === undefined ? null : toProject(row);
}
