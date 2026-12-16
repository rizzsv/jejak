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
