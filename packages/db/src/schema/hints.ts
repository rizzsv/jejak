import { sql } from "drizzle-orm";
import { check, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

/** First-run hints a user has closed (RIZ-98); gone with the user. One row per user and hint. */
export const USER_HINTS = ["commit-progress"] as const;

export const userHint = sqliteTable(
  "user_hint",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    hint: text("hint", { enum: USER_HINTS }).notNull(),
    dismissedAt: integer("dismissed_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.hint] }),
    check("user_hint_values", sql`${t.hint} IN ('commit-progress')`),
  ],
);
