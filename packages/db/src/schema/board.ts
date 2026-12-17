import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { createdAtColumn, idColumn, TAG_COLORS, updatedAtColumn } from "./columns";
import { project } from "./projects";

export const CARD_PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const;

export const boardColumn = sqliteTable(
  "board_column",
  {
    id: idColumn(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Fractional index (text) so a move updates one row. */
    position: text("position").notNull(),
    createdAt: createdAtColumn(),
  },
  (t) => [index("board_column_project_position_idx").on(t.projectId, t.position)],
);

export const card = sqliteTable(
  "card",
  {
    id: idColumn(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    /** SET NULL when a column is deleted; the API moves cards out before deleting a column. */
    columnId: text("column_id").references(() => boardColumn.id, { onDelete: "set null" }),
    /** Per-project number, shown as `${project.key}-${number}`. */
    number: integer("number").notNull(),
    title: text("title").notNull(),
    /** Markdown. */
    description: text("description"),
    priority: text("priority", { enum: CARD_PRIORITIES }).notNull().default("none"),
    /** Calendar date YYYY-MM-DD, no time zone. */
    dueDate: text("due_date"),
    position: text("position").notNull(),
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (t) => [
    uniqueIndex("card_project_number_unique").on(t.projectId, t.number),
    index("card_project_column_position_idx").on(t.projectId, t.columnId, t.position),
    index("card_column_idx").on(t.columnId),
    check("card_number_positive", sql`${t.number} > 0`),
    check(
      "card_priority_values",
      sql`${t.priority} IN ('none', 'low', 'medium', 'high', 'urgent')`,
    ),
    check(
      "card_due_date_format",
      sql`${t.dueDate} IS NULL OR ${t.dueDate} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
    ),
  ],
);

export const label = sqliteTable(
  "label",
  {
    id: idColumn(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color", { enum: TAG_COLORS }).notNull().default("slate"),
  },
  (t) => [uniqueIndex("label_project_name_unique").on(t.projectId, t.name)],
);

export const cardLabel = sqliteTable(
  "card_label",
  {
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => label.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.cardId, t.labelId] }),
    index("card_label_label_idx").on(t.labelId),
  ],
);

export const checklistItem = sqliteTable(
  "checklist_item",
  {
    id: idColumn(),
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    position: text("position").notNull(),
  },
  (t) => [index("checklist_item_card_position_idx").on(t.cardId, t.position)],
);

/** What a card activity row records (RIZ-109). */
export const CARD_ACTIVITY_TYPES = ["created", "moved", "priority", "due", "archived"] as const;

/**
 * Card history (RIZ-109), written in the same batch as the change it describes. `fromValue` and
 * `toValue` keep the values as they were at that moment (a column name, a priority, a YYYY-MM-DD
 * date), so a later rename or a deleted column does not rewrite the past.
 */
export const cardActivity = sqliteTable(
  "card_activity",
  {
    id: idColumn(),
    cardId: text("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    type: text("type", { enum: CARD_ACTIVITY_TYPES }).notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    createdAt: createdAtColumn(),
  },
  (t) => [
    index("card_activity_card_created_idx").on(t.cardId, t.createdAt),
    check(
      "card_activity_type_values",
      sql`${t.type} IN ('created', 'moved', 'priority', 'due', 'archived')`,
    ),
  ],
);
