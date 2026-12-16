import { sql } from "drizzle-orm";
import { check, index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { card } from "./board";
import { createdAtColumn, idColumn, updatedAtColumn } from "./columns";
import { project } from "./projects";

export const DOCUMENT_TYPES = ["prd", "erd", "doc"] as const;
export const DOCUMENT_FORMATS = ["markdown", "mermaid", "dbml", "image"] as const;

export const document = sqliteTable(
  "document",
  {
    id: idColumn(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    type: text("type", { enum: DOCUMENT_TYPES }).notNull(),
    title: text("title").notNull(),
    format: text("format", { enum: DOCUMENT_FORMATS }).notNull().default("markdown"),
    content: text("content").notNull().default(""),
    /** R2 object key when format = image. */
    imageKey: text("image_key"),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (t) => [
    index("document_project_type_idx").on(t.projectId, t.type, t.updatedAt),
    check("document_type_values", sql`${t.type} IN ('prd', 'erd', 'doc')`),
    check("document_format_values", sql`${t.format} IN ('markdown', 'mermaid', 'dbml', 'image')`),
  ],
);

export const documentVersion = sqliteTable(
  "document_version",
  {
    id: idColumn(),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
    /** Who saved this version. SET NULL keeps history if the author account is removed. */
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    format: text("format", { enum: DOCUMENT_FORMATS }).notNull(),
    content: text("content").notNull(),
    createdAt: createdAtColumn(),
  },
  (t) => [index("document_version_document_created_idx").on(t.documentId, t.createdAt)],
);

export const cardDocument = sqliteTable(
  "card_document",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => document.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.cardId, t.documentId] }),
    index("card_document_document_idx").on(t.documentId),
  ],
);
