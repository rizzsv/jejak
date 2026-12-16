import { z } from "zod";

/** Short project key used in URLs and card IDs, e.g. WEB in WEB-12. */
export const projectKeySchema = z
  .string()
  .regex(
    /^[A-Z][A-Z0-9]{1,4}$/,
    "Key 2-5 karakter: huruf besar di depan, lalu huruf besar atau angka.",
  );

export const projectStatusSchema = z.enum(["active", "archived"]);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

/** Names of the tag color tokens (tokens.css --tag-*). Never raw hex. */
export const tagColorSchema = z.enum([
  "slate",
  "teal",
  "amber",
  "rose",
  "green",
  "sky",
  "orange",
  "pink",
]);
export type TagColor = z.infer<typeof tagColorSchema>;

export const projectSchema = z.object({
  id: z.string(),
  key: projectKeySchema,
  name: z.string(),
  description: z.string().nullable(),
  color: tagColorSchema,
  status: projectStatusSchema,
  lastCommitAt: z.iso.datetime().nullable(),
  /** "Langkah berikutnya" of the newest progress commit, for the dashboard (RIZ-124). */
  lastNextStep: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type Project = z.infer<typeof projectSchema>;

export const PROJECT_LIST_DEFAULT_LIMIT = 20;
export const PROJECT_LIST_MAX_LIMIT = 50;

export const projectListQuerySchema = z.object({
  status: projectStatusSchema.default("active"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PROJECT_LIST_MAX_LIMIT)
    .default(PROJECT_LIST_DEFAULT_LIMIT),
  cursor: z.string().min(1).max(200).optional(),
});
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;

export const projectListResponseSchema = z.object({
  items: z.array(projectSchema),
  nextCursor: z.string().nullable(),
});
export type ProjectListResponse = z.infer<typeof projectListResponseSchema>;

export const PROJECT_NAME_MAX = 80;

export const createProjectInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama project wajib diisi.")
    .max(PROJECT_NAME_MAX, `Nama maksimal ${String(PROJECT_NAME_MAX)} karakter.`),
  /** Generated from the name when empty (RIZ-92). */
  key: projectKeySchema.optional(),
  color: tagColorSchema.default("slate"),
});
export type CreateProjectInput = z.input<typeof createProjectInputSchema>;

/** Default board columns of a new project, in order (RIZ-92). */
export const DEFAULT_COLUMN_NAMES = ["Backlog", "To do", "In progress", "Review", "Done"] as const;

/**
 * Key suggestion from a project name: initials of up to five words ("Vaaleant Web" → "VW"), or
 * the first letters of a single word ("Jejak" → "JEJ"). Letters and digits only; null when the
 * name has no usable letter at the start.
 */
export function suggestProjectKey(name: string): string | null {
  const words = name
    .normalize("NFD")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0];
  if (first === undefined) return null;
  const key =
    words.length === 1
      ? first.slice(0, 3)
      : words
          .map((word) => word[0])
          .join("")
          .slice(0, 5);
  const padded = key.length < 2 ? (first + "X").slice(0, 2) : key;
  return projectKeySchema.safeParse(padded).success ? padded : null;
}
