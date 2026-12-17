import { z } from "zod";
import { projectKeySchema, tagColorSchema } from "./project";

export const CARD_TITLE_MAX = 200;
export const CARD_DESCRIPTION_MAX = 20_000;
export const LABEL_NAME_MAX = 40;
export const CHECKLIST_TEXT_MAX = 500;
export const COLUMN_NAME_MAX = 40;
/** Columns per project (RIZ-99): plenty for a Kanban flow, and a bound on what one board loads. */
export const COLUMN_LIMIT = 20;
/** Characters of the description the board carries for the text filter (RIZ-107). */
export const EXCERPT_LENGTH = 1000;
/** Activity rows and linked commits a card detail returns, newest first (RIZ-109). */
export const CARD_HISTORY_LIMIT = 50;

export const cardPrioritySchema = z.enum(["none", "low", "medium", "high", "urgent"]);
export type CardPriority = z.infer<typeof cardPrioritySchema>;

const idSchema = z.string().min(1).max(64);

/** Calendar date without a time zone, e.g. 2026-12-31. */
export const dueDateSchema = z.iso.date("Tanggal harus berformat YYYY-MM-DD.");

const cardTitle = z
  .string()
  .trim()
  .min(1, "Judul card wajib diisi.")
  .max(CARD_TITLE_MAX, `Judul maksimal ${String(CARD_TITLE_MAX)} karakter.`);

export const labelSchema = z.object({ id: z.string(), name: z.string(), color: tagColorSchema });
export type Label = z.infer<typeof labelSchema>;

export const boardColumnSchema = z.object({ id: z.string(), name: z.string() });
export type BoardColumn = z.infer<typeof boardColumnSchema>;

export const cardSummarySchema = z.object({
  id: z.string(),
  number: z.number().int(),
  columnId: z.string(),
  title: z.string(),
  priority: cardPrioritySchema,
  dueDate: z.string().nullable(),
  /** Fractional index; the board is sorted by (position, id). */
  position: z.string(),
  labelIds: z.array(z.string()),
  checklist: z.object({ done: z.number().int(), total: z.number().int() }),
  documentCount: z.number().int(),
  /** First EXCERPT_LENGTH characters of the description, for the text filter. */
  excerpt: z.string(),
});
export type CardSummary = z.infer<typeof cardSummarySchema>;

/** Everything the board needs in one round trip (RIZ-99, RIZ-101). */
export const boardSchema = z.object({
  columns: z.array(boardColumnSchema),
  cards: z.array(cardSummarySchema),
  labels: z.array(labelSchema),
});
export type Board = z.infer<typeof boardSchema>;

export const checklistItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  done: z.boolean(),
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

export const cardDocumentSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.enum(["prd", "erd", "doc"]),
});

/** What a card activity row records (RIZ-109). */
export const cardActivityTypeSchema = z.enum(["created", "moved", "priority", "due", "archived"]);
export type CardActivityType = z.infer<typeof cardActivityTypeSchema>;

/** One line of card history. `from` and `to` are the values at that moment (column names, dates). */
export const cardActivitySchema = z.object({
  id: z.string(),
  type: cardActivityTypeSchema,
  from: z.string().nullable(),
  to: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type CardActivity = z.infer<typeof cardActivitySchema>;

/** A progress commit that links the card, shown in its history (RIZ-109). */
export const cardCommitSchema = z.object({
  id: z.string(),
  done: z.string(),
  createdAt: z.iso.datetime(),
});
export type CardCommit = z.infer<typeof cardCommitSchema>;

export const cardDetailSchema = cardSummarySchema.extend({
  description: z.string().nullable(),
  checklistItems: z.array(checklistItemSchema),
  documents: z.array(cardDocumentSchema),
  /** Newest first, at most CARD_HISTORY_LIMIT. */
  activity: z.array(cardActivitySchema),
  /** Newest first, at most CARD_HISTORY_LIMIT. */
  commits: z.array(cardCommitSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CardDetail = z.infer<typeof cardDetailSchema>;

export const createCardInputSchema = z.object({ columnId: idSchema, title: cardTitle });
export type CreateCardInput = z.infer<typeof createCardInputSchema>;

export const updateCardInputSchema = z
  .object({
    title: cardTitle,
    description: z
      .string()
      .max(CARD_DESCRIPTION_MAX, `Deskripsi maksimal ${String(CARD_DESCRIPTION_MAX)} karakter.`)
      .nullable(),
    priority: cardPrioritySchema,
    dueDate: dueDateSchema.nullable(),
    labelIds: z.array(idSchema).max(20),
    documentIds: z.array(idSchema).max(50),
  })
  .partial();
export type UpdateCardInput = z.infer<typeof updateCardInputSchema>;

/**
 * Move a card into `columnId` between two cards of that column (RIZ-100). `afterId` is the card
 * that ends up directly above it, `beforeId` the one directly below; null means the column edge.
 */
export const moveCardInputSchema = z.object({
  columnId: idSchema,
  afterId: idSchema.nullable(),
  beforeId: idSchema.nullable(),
});
export type MoveCardInput = z.infer<typeof moveCardInputSchema>;

export const createLabelInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama label wajib diisi.")
    .max(LABEL_NAME_MAX, `Nama label maksimal ${String(LABEL_NAME_MAX)} karakter.`),
  color: tagColorSchema,
});
export type CreateLabelInput = z.infer<typeof createLabelInputSchema>;
export const updateLabelInputSchema = createLabelInputSchema.partial();

const checklistText = z
  .string()
  .trim()
  .min(1, "Isi checklist wajib diisi.")
  .max(CHECKLIST_TEXT_MAX, `Checklist maksimal ${String(CHECKLIST_TEXT_MAX)} karakter.`);
export const createChecklistItemInputSchema = z.object({ text: checklistText });
/**
 * Edit, tick and/or reorder a checklist item (RIZ-101, RIZ-105). A reorder names the item that
 * ends up directly above it (`afterId`) and directly below (`beforeId`), null at an end; both
 * are sent together and the server computes one fractional key.
 */
export const updateChecklistItemInputSchema = z
  .object({
    text: checklistText.optional(),
    done: z.boolean().optional(),
    afterId: idSchema.nullable().optional(),
    beforeId: idSchema.nullable().optional(),
  })
  .refine((input) => (input.afterId === undefined) === (input.beforeId === undefined), {
    error: "Kirim afterId dan beforeId bersamaan.",
    path: ["afterId"],
  });
export type UpdateChecklistItemInput = z.infer<typeof updateChecklistItemInputSchema>;

/** PUT …/cards/:number/labels: replaces the card's labels (RIZ-101). */
export const setCardLabelsInputSchema = z.object({ labelIds: z.array(idSchema).max(20) });

/* Columns (RIZ-99) */

const columnName = z
  .string()
  .trim()
  .min(1, "Nama kolom wajib diisi.")
  .max(COLUMN_NAME_MAX, `Nama kolom maksimal ${String(COLUMN_NAME_MAX)} karakter.`);

export const createColumnInputSchema = z.object({ name: columnName });
export type CreateColumnInput = z.infer<typeof createColumnInputSchema>;

/**
 * Rename and/or reorder a column. A reorder names the column that ends up directly left of it
 * (`afterId`) and the one directly right (`beforeId`), null for the board edge; both are sent
 * together. The server computes one fractional key, so a reorder writes one row (ADR 0005).
 */
export const updateColumnInputSchema = z
  .object({
    name: columnName.optional(),
    afterId: idSchema.nullable().optional(),
    beforeId: idSchema.nullable().optional(),
  })
  .refine((input) => (input.afterId === undefined) === (input.beforeId === undefined), {
    error: "Kirim afterId dan beforeId bersamaan.",
    path: ["afterId"],
  })
  .refine((input) => input.name !== undefined || input.afterId !== undefined, {
    error: "Tidak ada yang diubah.",
  });
export type UpdateColumnInput = z.infer<typeof updateColumnInputSchema>;

/** DELETE …/columns/:id?moveCardsTo=<column id>: required while the column still has cards. */
export const deleteColumnQuerySchema = z.object({ moveCardsTo: idSchema.optional() });

/* Card IDs (RIZ-108, ADR 0007) */

/** `KEY-NUMBER`: the project key, a hyphen and the card number, e.g. JJK-12. */
const CARD_REF = /^([A-Za-z][A-Za-z0-9]{1,4})-([1-9][0-9]{0,8})$/;

export function formatCardRef(projectKey: string, number: number) {
  return `${projectKey}-${String(number)}`;
}

/**
 * Reads a card ID typed by a person or found in a URL. Case does not matter ("jjk-12" is JJK-12)
 * and surrounding spaces are ignored. Anything else is null.
 */
export function parseCardRef(value: string): { projectKey: string; number: number } | null {
  const match = CARD_REF.exec(value.trim());
  if (match === null) return null;
  const projectKey = projectKeySchema.safeParse(match[1]?.toUpperCase());
  if (!projectKey.success) return null;
  return { projectKey: projectKey.data, number: Number(match[2]) };
}

/** GET /api/v1/cards/by-number/:ref: where a card ID points, for the palette (RIZ-100, RIZ-108). */
export const cardRefResultSchema = z.object({
  projectKey: z.string(),
  projectName: z.string(),
  number: z.number().int(),
  title: z.string(),
});
export type CardRefResult = z.infer<typeof cardRefResultSchema>;
