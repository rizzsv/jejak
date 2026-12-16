import { integer, text } from "drizzle-orm/sqlite-core";
import { createId } from "../id";

/** Primary key: ULID-style text id generated in the app. */
export const idColumn = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());

export const createdAtColumn = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

export const updatedAtColumn = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date());

/** Names of the tag color tokens in apps/web tokens.css. Mirrors tagColorSchema in @vaaleant/shared. */
export const TAG_COLORS = [
  "slate",
  "teal",
  "amber",
  "rose",
  "green",
  "sky",
  "orange",
  "pink",
] as const;
