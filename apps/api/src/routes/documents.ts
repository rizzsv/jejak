import {
  createDocumentInputSchema,
  documentTypeSchema,
  updateDocumentInputSchema,
} from "@vaaleant/shared";
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import {
  createDocument,
  deleteDocument,
  getDocument,
  getVersion,
  listDocuments,
  listVersions,
  restoreVersion,
  saveVersion,
  updateDocument,
} from "../data/documents";
import { jsonError } from "../errors";
import { projectScope } from "../project-scope";
import type { ProjectEnv } from "../project-scope";
import { validate } from "../validate";

const idParam = z.object({ id: z.string().min(1).max(64) });
const versionParam = idParam.extend({ versionId: z.string().min(1).max(64) });

function documentNotFound(c: Context) {
  return jsonError(c, 404, "not_found", "Document not found.");
}

/** /api/v1/projects/:key/documents (RIZ-110, RIZ-111). */
export const documentRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .get("/", validate("query", z.object({ type: documentTypeSchema.optional() })), async (c) =>
    c.json(await listDocuments(c.var.db, c.var.project.id, c.req.valid("query").type), 200),
  )
  .post("/", validate("json", createDocumentInputSchema), async (c) => {
    const created = await createDocument(c.var.db, c.var.project.id, c.req.valid("json"));
    return c.json(created, 201);
  })
  .get("/:id", validate("param", idParam), async (c) => {
    const found = await getDocument(c.var.db, c.var.project.id, c.req.valid("param").id);
    return found === null ? documentNotFound(c) : c.json(found, 200);
  })
  .patch(
    "/:id",
    validate("param", idParam),
    validate("json", updateDocumentInputSchema),
    async (c) => {
      const result = await updateDocument(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").id,
        c.var.userId,
        c.req.valid("json"),
      );
      if (result.kind === "not_found") return documentNotFound(c);
      if (result.kind === "conflict") {
        return c.json(
          {
            error: {
              code: "conflict" as const,
              message: "The document changed since you opened it.",
            },
            current: result.current,
          },
          409,
        );
      }
      return c.json(result.value, 200);
    },
  )
  .delete("/:id", validate("param", idParam), async (c) => {
    const deleted = await deleteDocument(c.var.db, c.var.project.id, c.req.valid("param").id);
    return deleted ? c.body(null, 204) : documentNotFound(c);
  })
  .get("/:id/versions", validate("param", idParam), async (c) => {
    const items = await listVersions(c.var.db, c.var.project.id, c.req.valid("param").id);
    return items === null ? documentNotFound(c) : c.json({ items }, 200);
  })
  .post("/:id/versions", validate("param", idParam), async (c) => {
    const saved = await saveVersion(
      c.var.db,
      c.var.project.id,
      c.req.valid("param").id,
      c.var.userId,
    );
    return saved ? c.body(null, 201) : documentNotFound(c);
  })
  .get("/:id/versions/:versionId", validate("param", versionParam), async (c) => {
    const { id, versionId } = c.req.valid("param");
    const version = await getVersion(c.var.db, c.var.project.id, id, versionId);
    return version === null
      ? jsonError(c, 404, "not_found", "Version not found.")
      : c.json(version, 200);
  })
  .post("/:id/versions/:versionId/restore", validate("param", versionParam), async (c) => {
    const { id, versionId } = c.req.valid("param");
    const restored = await restoreVersion(c.var.db, c.var.project.id, id, versionId, c.var.userId);
    return restored === null
      ? jsonError(c, 404, "not_found", "Version not found.")
      : c.json(restored, 200);
  });
