import {
  createProjectInputSchema,
  projectKeySchema,
  projectListQuerySchema,
  updateProjectInputSchema,
} from "@vaaleant/shared";
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import type { AuthedEnv } from "../app-env";
import { projectCursorSchema } from "../data/project-cursor";
import { deleteFilesWithPrefix } from "../data/account";
import { projectFilePrefix } from "../data/files";
import {
  createProject,
  deleteArchivedProject,
  getProjectByKey,
  listProjects,
  setProjectStatus,
  updateProject,
} from "../data/projects";
import type { ProjectChangeResult } from "../data/projects";
import { jsonError } from "../errors";
import { log } from "../log";
import { limitWrites, requireUser } from "../middleware";
import { validate } from "../validate";
import { boardRoutes, cardRoutes, columnRoutes, labelRoutes } from "./board";
import { commitRoutes } from "./commits";
import { documentRoutes } from "./documents";

const listQuerySchema = projectListQuerySchema.extend({
  cursor: projectCursorSchema.optional(),
});

const keyParam = validate("param", z.object({ key: projectKeySchema }));

const NOT_FOUND = "Project not found.";
const ARCHIVED = "This project is archived. Restore it before changing it.";

export const projectRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .use(limitWrites)
  .get("/", validate("query", listQuerySchema), async (c) => {
    const result = await listProjects(c.var.db, c.var.userId, c.req.valid("query"));
    if ("kind" in result) {
      return jsonError(c, 400, "validation_failed", "Invalid input.", {
        cursor: ["Cursor belongs to another sort order."],
      });
    }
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
  .get("/:key", keyParam, async (c) => {
    const found = await getProjectByKey(c.var.db, c.var.userId, c.req.valid("param").key);
    if (found === null) {
      // Same answer for "does not exist" and "belongs to someone else" (RIZ-88).
      return jsonError(c, 404, "not_found", NOT_FOUND);
    }
    return c.json(found, 200);
  })
  .patch("/:key", keyParam, validate("json", updateProjectInputSchema), async (c) => {
    const { key } = c.req.valid("param");
    const result = await updateProject(c.var.db, c.var.userId, key, c.req.valid("json"));
    if (result.kind === "ok") return c.json(result.value, 200);
    if (result.kind === "archived") return jsonError(c, 409, "conflict", ARCHIVED);
    return jsonError(c, 404, "not_found", NOT_FOUND);
  })
  .post("/:key/archive", keyParam, async (c) => {
    const result = await setProjectStatus(
      c.var.db,
      c.var.userId,
      c.req.valid("param").key,
      "archived",
    );
    return changed(c, result);
  })
  .post("/:key/restore", keyParam, async (c) => {
    const result = await setProjectStatus(
      c.var.db,
      c.var.userId,
      c.req.valid("param").key,
      "active",
    );
    return changed(c, result);
  })
  .delete("/:key", keyParam, async (c) => {
    const { key } = c.req.valid("param");
    const existing = await getProjectByKey(c.var.db, c.var.userId, key);
    if (existing === null) return jsonError(c, 404, "not_found", NOT_FOUND);
    if (existing.status !== "archived") {
      return jsonError(c, 409, "conflict", "Archive the project before deleting it.");
    }
    // Files first: if R2 fails the project stays archived and the delete can be retried, so no
    // file is ever left without its project (RIZ-92).
    const files = await deleteFilesWithPrefix(
      c.env.FILES,
      projectFilePrefix(c.var.userId, existing.id),
    );
    const result = await deleteArchivedProject(c.var.db, c.var.userId, key);
    if (result.kind === "not_found") return jsonError(c, 404, "not_found", NOT_FOUND);
    if (result.kind === "active") {
      return jsonError(c, 409, "conflict", "Archive the project before deleting it.");
    }
    log("info", "project.deleted", { requestId: c.var.requestId, files });
    return c.body(null, 204);
  })
  .route("/:key/commits", commitRoutes)
  .route("/:key/board", boardRoutes)
  .route("/:key/columns", columnRoutes)
  .route("/:key/cards", cardRoutes)
  .route("/:key/labels", labelRoutes)
  .route("/:key/documents", documentRoutes);

function changed(c: Context<AuthedEnv>, result: ProjectChangeResult) {
  if (result.kind === "ok") return c.json(result.value, 200);
  return jsonError(c, 404, "not_found", NOT_FOUND);
}
