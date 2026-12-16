import { z } from "zod";

export const DOCUMENT_TITLE_MAX = 200;
/** Markdown and diagram source are capped at 500 KB (RIZ-110). */
export const DOCUMENT_CONTENT_MAX = 500_000;
/** At most one automatic version per document per 10 minutes (RIZ-111). */
export const VERSION_INTERVAL_MS = 10 * 60 * 1000;
export const VERSION_KEEP = 50;

export const documentTypeSchema = z.enum(["prd", "erd", "doc"]);
export type DocumentType = z.infer<typeof documentTypeSchema>;
/**
 * Formats that can be written in the editor. "image" exists in the schema for the R2 upload
 * (RIZ-118) and is not accepted until that is built.
 */
export const documentFormatSchema = z.enum(["markdown", "mermaid", "dbml"]);
export type DocumentFormat = z.infer<typeof documentFormatSchema>;

const documentTitle = z
  .string()
  .trim()
  .min(1, "Judul dokumen wajib diisi.")
  .max(DOCUMENT_TITLE_MAX, `Judul maksimal ${String(DOCUMENT_TITLE_MAX)} karakter.`);

export const documentSummarySchema = z.object({
  id: z.string(),
  type: documentTypeSchema,
  title: z.string(),
  format: z.enum(["markdown", "mermaid", "dbml", "image"]),
  updatedAt: z.iso.datetime(),
});
export type DocumentSummary = z.infer<typeof documentSummarySchema>;

export const documentListSchema = z.object({ items: z.array(documentSummarySchema) });

export const documentCardSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  columnName: z.string().nullable(),
});

export const documentDetailSchema = documentSummarySchema.extend({
  content: z.string(),
  createdAt: z.iso.datetime(),
  cards: z.array(documentCardSchema),
});
export type DocumentDetail = z.infer<typeof documentDetailSchema>;

export const createDocumentInputSchema = z.object({
  type: documentTypeSchema,
  title: documentTitle,
  format: documentFormatSchema.default("markdown"),
});
export type CreateDocumentInput = z.input<typeof createDocumentInputSchema>;

export const updateDocumentInputSchema = z.object({
  title: documentTitle.optional(),
  content: z
    .string()
    .max(DOCUMENT_CONTENT_MAX, "Isi dokumen terlalu besar (maksimal 500 KB).")
    .optional(),
  /** updatedAt the client last saw; a newer one on the server answers 409 conflict. */
  baseUpdatedAt: z.iso.datetime(),
});
export type UpdateDocumentInput = z.infer<typeof updateDocumentInputSchema>;

export const documentVersionSummarySchema = z.object({
  id: z.string(),
  createdAt: z.iso.datetime(),
  authorName: z.string().nullable(),
});
export type DocumentVersionSummary = z.infer<typeof documentVersionSummarySchema>;
export const documentVersionListSchema = z.object({
  items: z.array(documentVersionSummarySchema),
});
export const documentVersionSchema = documentVersionSummarySchema.extend({
  format: z.enum(["markdown", "mermaid", "dbml", "image"]),
  content: z.string(),
});
export type DocumentVersion = z.infer<typeof documentVersionSchema>;
