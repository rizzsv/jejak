import {
  createProjectInputSchema,
  projectKeySchema,
  projectListQuerySchema,
} from "@vaaleant/shared";
import { Hono } from "hono";
import { z } from "zod";
import type { AuthedEnv } from "../app-env";
import { projectCursorSchema } from "../data/project-cursor";
import { createProject, getProjectByKey, listProjects } from "../data/projects";
import { jsonError } from "../errors";
import { limitWrites, requireUser } from "../middleware";
import { validate } from "../validate";
import { boardRoutes, cardRoutes, labelRoutes } from "./board";
import { commitRoutes } from "./commits";
import { documentRoutes } from "./documents";

const listQuerySchema = projectListQuerySchema.extend({
  cursor: projectCursorSchema.optional(),
});

export const projectRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .use(limitWrites)
  .get("/", validate("query", listQuerySchema), async (c) => {
    const result = await listProjects(c.var.db, c.var.userId, c.req.valid("query"));
    return c.json(result, 200);
  })
  .post("/", validate("json", createProjectInputSchema), async (c) => {
    const result = await createProject(c.var.db, c.var.userId, c.req.valid("json"));
    if (result.kind === "no_key") {
      return jsonError(c, 400, "validation_failed", "Invalid input.", {
        key: ["Isi key project: 2-5 huruf besar atau angka, diawali huruf."],
      });
    }
    if (result.kind === "key_taken") {
      return jsonError(c, 409, "conflict", "A project with this key already exists.", {
        key: [`Key ${result.key} sudah dipakai project lain.`],
      });
    }
    return c.json(result.value, 201);
  })
  .get("/:key", validate("param", z.object({ key: projectKeySchema })), async (c) => {
    const found = await getProjectByKey(c.var.db, c.var.userId, c.req.valid("param").key);
    if (found === null) {
      // Same answer for "does not exist" and "belongs to someone else" (RIZ-88).
      return jsonError(c, 404, "not_found", "Project not found.");
    }
    return c.json(found, 200);
  })
  .route("/:key/commits", commitRoutes)
  .route("/:key/board", boardRoutes)
  .route("/:key/cards", cardRoutes)
  .route("/:key/labels", labelRoutes)
  .route("/:key/documents", documentRoutes);
