import { z } from "zod";

/** Each progress field holds at most this many characters (RIZ-121). */
export const PROGRESS_TEXT_MAX = 2000;
/** A commit can be corrected or deleted for this long after it is saved; then it is a record. */
export const PROGRESS_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PROGRESS_LIST_LIMIT = 30;

function requiredText(label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} wajib diisi.`)
    .max(PROGRESS_TEXT_MAX, `${label} maksimal ${String(PROGRESS_TEXT_MAX)} karakter.`);
}

/** Empty optional text is stored as null, not as "". */
const optionalText = z
  .string()
  .trim()
  .max(PROGRESS_TEXT_MAX, `Blocker maksimal ${String(PROGRESS_TEXT_MAX)} karakter.`)
  .nullish()
  .transform((value) => (value ? value : null));

export const progressCommitInputSchema = z.object({
  done: requiredText("Yang selesai"),
  lastPosition: requiredText("Posisi terakhir"),
  nextStep: requiredText("Langkah berikutnya"),
  blocker: optionalText,
  /** Card in the same project, or null. */
  cardId: z.string().min(1).max(64).nullish(),
});
export type ProgressCommitInput = z.input<typeof progressCommitInputSchema>;

export const progressCommitPatchSchema = progressCommitInputSchema.partial();

export const linkedCardSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
});
export type LinkedCard = z.infer<typeof linkedCardSchema>;

export const progressCommitSchema = z.object({
  id: z.string(),
  done: z.string(),
  lastPosition: z.string(),
  nextStep: z.string(),
  blocker: z.string().nullable(),
  card: linkedCardSchema.nullable(),
  createdAt: z.iso.datetime(),
  /** After this time the commit can no longer be edited or deleted. */
  editableUntil: z.iso.datetime(),
});
export type ProgressCommit = z.infer<typeof progressCommitSchema>;

export const progressCommitListSchema = z.object({
  items: z.array(progressCommitSchema),
  nextCursor: z.string().nullable(),
});
export type ProgressCommitList = z.infer<typeof progressCommitListSchema>;

export const latestProgressCommitSchema = z.object({ commit: progressCommitSchema.nullable() });
export type LatestProgressCommit = z.infer<typeof latestProgressCommitSchema>;
