import { z } from "zod";
import { tagColorSchema } from "./project";

export const CARD_TITLE_MAX = 200;
export const CARD_DESCRIPTION_MAX = 20_000;
export const LABEL_NAME_MAX = 40;
export const CHECKLIST_TEXT_MAX = 500;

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
  /** First 300 characters of the description, for the text filter. */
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

export const cardDetailSchema = cardSummarySchema.extend({
  description: z.string().nullable(),
  checklistItems: z.array(checklistItemSchema),
  documents: z.array(cardDocumentSchema),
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
export const updateChecklistItemInputSchema = z
  .object({ text: checklistText, done: z.boolean() })
  .partial();
