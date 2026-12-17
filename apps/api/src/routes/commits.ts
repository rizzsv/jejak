import {
  PROGRESS_LIST_LIMIT,
  progressCommitInputSchema,
  progressCommitPatchSchema,
} from "@vaaleant/shared";
import { Hono } from "hono";
import { z } from "zod";
import {
  cardInProject,
  commitCursorSchema,
  createCommit,
  deleteCommit,
  latestCommit,
  listCommits,
  updateCommit,
} from "../data/commits";
import type { EditResult } from "../data/commits";
import { jsonError } from "../errors";
import { projectScope } from "../project-scope";
import type { ProjectEnv } from "../project-scope";
import { validate } from "../validate";
import type { Context } from "hono";

const idParam = z.object({ id: z.string().min(1).max(64) });

function editError(c: Context, result: Exclude<EditResult<unknown>, { kind: "ok" }>) {
  if (result.kind === "not_found") return jsonError(c, 404, "not_found", "Commit not found.");
  if (result.kind === "locked") {
    return jsonError(c, 409, "conflict", "Commits can only be changed within 24 hours.");
  }
  return jsonError(c, 400, "validation_failed", "Invalid input.", {
    cardId: ["Card tidak ada di project ini."],
  });
}

/** /api/v1/projects/:key/commits (RIZ-121). */
export const commitRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .get(
    "/",
    validate(
      "query",
      z.object({
        limit: z.coerce.number().int().min(1).max(50).default(PROGRESS_LIST_LIMIT),
        cursor: commitCursorSchema.optional(),
      }),
    ),
    async (c) => c.json(await listCommits(c.var.db, c.var.project.id, c.req.valid("query")), 200),
  )
  .get("/latest", async (c) =>
    c.json({ commit: await latestCommit(c.var.db, c.var.project.id) }, 200),
  )
  .post("/", validate("json", progressCommitInputSchema), async (c) => {
    const input = c.req.valid("json");
    const cardId = input.cardId ?? null;
    if (cardId !== null && !(await cardInProject(c.var.db, c.var.project.id, cardId))) {
      return jsonError(c, 400, "validation_failed", "Invalid input.", {
        cardId: ["Card tidak ada di project ini."],
      });
    }
    const commit = await createCommit(c.var.db, c.var.project.id, { ...input, cardId });
    return c.json(commit, 201);
  })
  .patch(
    "/:id",
    validate("param", idParam),
    validate("json", progressCommitPatchSchema),
    async (c) => {
      const result = await updateCommit(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      if (result.kind !== "ok") return editError(c, result);
      return c.json(result.value, 200);
    },
  )
  .delete("/:id", validate("param", idParam), async (c) => {
    const result = await deleteCommit(c.var.db, c.var.project.id, c.req.valid("param").id);
    if (result.kind !== "ok") return editError(c, result);
    return c.body(null, 204);
  });
