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
  /** Open cards in the column named "In progress" (DECISIONS #81), for the dashboard (RIZ-95). */
  inProgressCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Project = z.infer<typeof projectSchema>;

export const PROJECT_LIST_DEFAULT_LIMIT = 20;
export const PROJECT_LIST_MAX_LIMIT = 50;

/**
 * Dashboard orders (RIZ-95): newest progress commit first (projects without one last, then the
 * most recently changed), name A to Z, or most recently changed.
 */
export const projectSortSchema = z.enum(["recent", "name", "updated"]);
export type ProjectSort = z.infer<typeof projectSortSchema>;

export const projectListQuerySchema = z.object({
  status: projectStatusSchema.default("active"),
  sort: projectSortSchema.default("recent"),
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
export const PROJECT_DESCRIPTION_MAX = 500;

const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Nama project wajib diisi.")
  .max(PROJECT_NAME_MAX, `Nama maksimal ${String(PROJECT_NAME_MAX)} karakter.`);

/** Optional description: trimmed, and an empty one is stored as null. */
const projectDescriptionSchema = z
  .string()
  .trim()
  .max(PROJECT_DESCRIPTION_MAX, `Deskripsi maksimal ${String(PROJECT_DESCRIPTION_MAX)} karakter.`)
  .transform((value) => (value === "" ? null : value));

export const createProjectInputSchema = z.object({
  name: projectNameSchema,
  /** Generated from the name when empty (RIZ-92). */
  key: projectKeySchema.optional(),
  description: projectDescriptionSchema.nullable().optional(),
  color: tagColorSchema.default("slate"),
});
export type CreateProjectInput = z.input<typeof createProjectInputSchema>;

/**
 * Rename, describe or recolor a project (RIZ-92). The key never changes: card IDs such as
 * WEB-12 and links depend on it. Unknown fields (userId, status, key) are stripped.
 */
export const updateProjectInputSchema = z
  .object({
    name: projectNameSchema.optional(),
    description: projectDescriptionSchema.nullable().optional(),
    color: tagColorSchema.optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined || input.description !== undefined || input.color !== undefined,
    { error: "Tidak ada yang diubah." },
  );
export type UpdateProjectInput = z.input<typeof updateProjectInputSchema>;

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
