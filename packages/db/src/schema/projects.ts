import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { createdAtColumn, idColumn, TAG_COLORS, updatedAtColumn } from "./columns";

export const project = sqliteTable(
  "project",
  {
    id: idColumn(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    color: text("color", { enum: TAG_COLORS }).notNull().default("slate"),
    status: text("status", { enum: ["active", "archived"] })
      .notNull()
      .default("active"),
    /** Last card number handed out; the next card gets cardSeq + 1. */
    cardSeq: integer("card_seq").notNull().default(0),
    lastCommitAt: integer("last_commit_at", { mode: "timestamp_ms" }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (t) => [
    uniqueIndex("project_user_key_unique").on(t.userId, t.key),
    index("project_user_status_last_commit_idx").on(t.userId, t.status, t.lastCommitAt, t.id),
    check(
      "project_key_format",
      sql`length(${t.key}) BETWEEN 2 AND 5 AND substr(${t.key}, 1, 1) GLOB '[A-Z]' AND ${t.key} NOT GLOB '*[^A-Z0-9]*'`,
    ),
    check("project_status_values", sql`${t.status} IN ('active', 'archived')`),
    check("project_card_seq_non_negative", sql`${t.cardSeq} >= 0`),
  ],
);
