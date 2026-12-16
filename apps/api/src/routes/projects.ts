import { projectKeySchema, projectListQuerySchema } from "@vaaleant/shared";
import { Hono } from "hono";
import { z } from "zod";
import type { AuthedEnv } from "../app-env";
import { projectCursorSchema } from "../data/project-cursor";
import { getProjectByKey, listProjects } from "../data/projects";
import { jsonError } from "../errors";
import { requireUser } from "../middleware";
import { validate } from "../validate";

const listQuerySchema = projectListQuerySchema.extend({
  cursor: projectCursorSchema.optional(),
});

export const projectRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .get("/", validate("query", listQuerySchema), async (c) => {
    const result = await listProjects(c.var.db, c.var.userId, c.req.valid("query"));
    return c.json(result, 200);
  })
  .get("/:key", validate("param", z.object({ key: projectKeySchema })), async (c) => {
    const found = await getProjectByKey(c.var.db, c.var.userId, c.req.valid("param").key);
    if (found === null) {
      // Same answer for "does not exist" and "belongs to someone else" (RIZ-88).
      return jsonError(c, 404, "not_found", "Project not found.");
    }
    return c.json(found, 200);
  });
