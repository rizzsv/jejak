import {
  createCardInputSchema,
  createChecklistItemInputSchema,
  createColumnInputSchema,
  createLabelInputSchema,
  deleteColumnQuerySchema,
  moveCardInputSchema,
  parseCardRef,
  setCardLabelsInputSchema,
  updateCardInputSchema,
  updateChecklistItemInputSchema,
  updateColumnInputSchema,
  updateLabelInputSchema,
} from "@vaaleant/shared";
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import {
  addChecklistItem,
  archiveCard,
  createCard,
  createLabel,
  deleteCard,
  deleteChecklistItem,
  deleteLabel,
  findCardByRef,
  getBoard,
  getCardDetail,
  moveCard,
  updateCard,
  updateChecklistItem,
  updateLabel,
} from "../data/board";
import type { CardResult } from "../data/board";
import { createColumn, deleteColumn, updateColumn } from "../data/columns";
import type { ColumnResult } from "../data/columns";
import type { AuthedEnv } from "../app-env";
import { requireUser } from "../middleware";
import { jsonError } from "../errors";
import { projectScope } from "../project-scope";
import type { ProjectEnv } from "../project-scope";
import { validate } from "../validate";

const cardParam = z.object({ number: z.coerce.number().int().positive() });
const idParam = z.object({ id: z.string().min(1).max(64) });
const itemParam = cardParam.extend({ itemId: z.string().min(1).max(64) });

function cardNotFound(c: Context) {
  return jsonError(c, 404, "not_found", "Card not found.");
}

function cardError(c: Context, result: Exclude<CardResult<unknown>, { kind: "ok" }>) {
  if (result.kind === "not_found") return cardNotFound(c);
  return jsonError(c, 400, "validation_failed", "Invalid input.", {
    [result.field ?? "_"]: [result.message ?? "Input tidak valid."],
  });
}

/** /api/v1/projects/:key/board: columns, cards, labels in one response (RIZ-99). */
export const boardRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .get("/", async (c) => c.json(await getBoard(c.var.db, c.var.project.id), 200));

/** /api/v1/projects/:key/cards (RIZ-100, RIZ-101). Cards are addressed by their number (KEY-n). */
export const cardRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .post("/", validate("json", createCardInputSchema), async (c) => {
    const result = await createCard(c.var.db, c.var.project.id, c.req.valid("json"));
    if (result.kind !== "ok") return cardError(c, result);
    return c.json(result.value, 201);
  })
  .get("/:number", validate("param", cardParam), async (c) => {
    const detail = await getCardDetail(c.var.db, c.var.project.id, c.req.valid("param").number);
    return detail === null ? cardNotFound(c) : c.json(detail, 200);
  })
  .patch(
    "/:number",
    validate("param", cardParam),
    validate("json", updateCardInputSchema),
    async (c) => {
      const result = await updateCard(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").number,
        c.req.valid("json"),
      );
      if (result.kind !== "ok") return cardError(c, result);
      return c.json(result.value, 200);
    },
  )
  .post(
    "/:number/move",
    validate("param", cardParam),
    validate("json", moveCardInputSchema),
    async (c) => {
      const result = await moveCard(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").number,
        c.req.valid("json"),
      );
      if (result.kind !== "ok") return cardError(c, result);
      return c.json(result.value, 200);
    },
  )
  .post("/:number/archive", validate("param", cardParam), async (c) => {
    const archived = await archiveCard(c.var.db, c.var.project.id, c.req.valid("param").number);
    return archived ? c.body(null, 204) : cardNotFound(c);
  })
  .put(
    "/:number/labels",
    validate("param", cardParam),
    validate("json", setCardLabelsInputSchema),
    async (c) => {
      const result = await updateCard(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").number,
        c.req.valid("json"),
      );
      if (result.kind !== "ok") return cardError(c, result);
      return c.json(result.value, 200);
    },
  )
  .delete("/:number", validate("param", cardParam), async (c) => {
    const deleted = await deleteCard(c.var.db, c.var.project.id, c.req.valid("param").number);
    return deleted ? c.body(null, 204) : cardNotFound(c);
  })
  .post(
    "/:number/checklist",
    validate("param", cardParam),
    validate("json", createChecklistItemInputSchema),
    async (c) => {
      const item = await addChecklistItem(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").number,
        c.req.valid("json").text,
      );
      return item === null ? cardNotFound(c) : c.json(item, 201);
    },
  )
  .patch(
    "/:number/checklist/:itemId",
    validate("param", itemParam),
    validate("json", updateChecklistItemInputSchema),
    async (c) => {
      const { number, itemId } = c.req.valid("param");
      const item = await updateChecklistItem(
        c.var.db,
        c.var.project.id,
        number,
        itemId,
        c.req.valid("json"),
      );
      if (item === "invalid") {
        return jsonError(c, 400, "validation_failed", "Invalid input.", {
          afterId: ["Item tetangga tidak ada di checklist card ini."],
        });
      }
      return item === null
        ? jsonError(c, 404, "not_found", "Checklist item not found.")
        : c.json(item, 200);
    },
  )
  .delete("/:number/checklist/:itemId", validate("param", itemParam), async (c) => {
    const { number, itemId } = c.req.valid("param");
    const deleted = await deleteChecklistItem(c.var.db, c.var.project.id, number, itemId);
    return deleted
      ? c.body(null, 204)
      : jsonError(c, 404, "not_found", "Checklist item not found.");
  });

function labelTaken(c: Context) {
  return jsonError(c, 409, "conflict", "A label with this name already exists.", {
    name: ["Nama label sudah dipakai di project ini."],
  });
}

/** /api/v1/projects/:key/labels (RIZ-101). Renaming changes every card at once (join table). */
export const labelRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .post("/", validate("json", createLabelInputSchema), async (c) => {
    const created = await createLabel(c.var.db, c.var.project.id, c.req.valid("json"));
    return created === "conflict" ? labelTaken(c) : c.json(created, 201);
  })
  .patch(
    "/:id",
    validate("param", idParam),
    validate("json", updateLabelInputSchema),
    async (c) => {
      const result = await updateLabel(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      if (result === "not_found") return jsonError(c, 404, "not_found", "Label not found.");
      if (result === "conflict") return labelTaken(c);
      return c.json(result, 200);
    },
  )
  .delete("/:id", validate("param", idParam), async (c) => {
    const deleted = await deleteLabel(c.var.db, c.var.project.id, c.req.valid("param").id);
    return deleted ? c.body(null, 204) : jsonError(c, 404, "not_found", "Label not found.");
  });

function columnError(c: Context, result: Exclude<ColumnResult<unknown>, { kind: "ok" }>) {
  if (result.kind === "not_found") return jsonError(c, 404, "not_found", "Column not found.");
  if (result.kind === "conflict") {
    return jsonError(c, 409, "conflict", result.message, { [result.field]: [result.message] });
  }
  return jsonError(c, 400, "validation_failed", "Invalid input.", {
    [result.field]: [result.message],
  });
}

/** /api/v1/projects/:key/columns (RIZ-99): add, rename, reorder and delete board columns. */
export const columnRoutes = new Hono<ProjectEnv>()
  .use(projectScope)
  .post("/", validate("json", createColumnInputSchema), async (c) => {
    const result = await createColumn(c.var.db, c.var.project.id, c.req.valid("json"));
    if (result.kind !== "ok") return columnError(c, result);
    return c.json(result.value, 201);
  })
  .patch(
    "/:id",
    validate("param", idParam),
    validate("json", updateColumnInputSchema),
    async (c) => {
      const result = await updateColumn(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").id,
        c.req.valid("json"),
      );
      if (result.kind !== "ok") return columnError(c, result);
      return c.json(result.value, 200);
    },
  )
  .delete(
    "/:id",
    validate("param", idParam),
    validate("query", deleteColumnQuerySchema),
    async (c) => {
      const result = await deleteColumn(
        c.var.db,
        c.var.project.id,
        c.req.valid("param").id,
        c.req.valid("query").moveCardsTo,
      );
      if (result.kind !== "ok") return columnError(c, result);
      return c.json(result.value, 200);
    },
  );

const refParam = z.object({ ref: z.string().min(1).max(20) });

/**
 * /api/v1/cards/by-number/:ref (RIZ-100, RIZ-108): resolves a typed card ID such as JJK-12 to its
 * project and title, only among the signed-in user's projects.
 */
export const cardLookupRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .get("/by-number/:ref", validate("param", refParam), async (c) => {
    const ref = parseCardRef(c.req.valid("param").ref);
    const found =
      ref === null ? null : await findCardByRef(c.var.db, c.var.userId, ref.projectKey, ref.number);
    return found === null ? cardNotFound(c) : c.json(found, 200);
  });
