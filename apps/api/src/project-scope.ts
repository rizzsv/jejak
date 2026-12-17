import { project } from "@vaaleant/db";
import { projectKeySchema } from "@vaaleant/shared";
import { and, eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import type { AuthedEnv } from "./app-env";
import { jsonError } from "./errors";

export interface OwnedProject {
  id: string;
  key: string;
  status: "active" | "archived";
}

/** Context for every route under /projects/:key/…: the project is the signed-in user's own. */
export interface ProjectEnv extends AuthedEnv {
  Variables: AuthedEnv["Variables"] & { project: OwnedProject };
}

/**
 * Resolves `:key` to a project owned by the signed-in user, or answers 404 (the same answer for
 * "missing" and "someone else's", RIZ-88). Every query in a project route then filters on this
 * project id, so a resource of another user can never be read or changed through these routes.
 * Archived projects are read-only until restored (RIZ-92): writes answer 409.
 */
export const projectScope = createMiddleware<ProjectEnv>(async (c, next) => {
  const parsed = projectKeySchema.safeParse(c.req.param("key"));
  if (!parsed.success) return jsonError(c, 404, "not_found", "Project not found.");

  const found = await c.var.db.query.project.findFirst({
    columns: { id: true, key: true, status: true },
    where: and(eq(project.userId, c.var.userId), eq(project.key, parsed.data)),
  });
  if (found === undefined) return jsonError(c, 404, "not_found", "Project not found.");
  if (found.status === "archived" && c.req.method !== "GET") {
    return jsonError(c, 409, "conflict", "This project is archived. Restore it to make changes.");
  }
  c.set("project", found);
  await next();
  return undefined;
});
