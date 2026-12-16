import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { card } from "./board";
import { createdAtColumn, idColumn } from "./columns";
import { project } from "./projects";

/** PRD "ProgressCommit": selesai = done, posisi_terakhir = lastPosition, langkah_berikutnya = nextStep. */
export const progressCommit = sqliteTable(
  "progress_commit",
  {
    id: idColumn(),
    projectId: text("project_id")
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    /** Optional link to the card being worked on. Deleting the card keeps the commit. */
    cardId: text("card_id").references(() => card.id, { onDelete: "set null" }),
    done: text("done").notNull(),
    lastPosition: text("last_position").notNull(),
    nextStep: text("next_step").notNull(),
    blocker: text("blocker"),
    createdAt: createdAtColumn(),
  },
  (t) => [index("progress_commit_project_created_idx").on(t.projectId, t.createdAt)],
);
