import { z } from "zod";

/** Stable error codes. The web app maps each code to Indonesian copy. */
export const apiErrorCodeSchema = z.enum([
  "unauthorized",
  "not_found",
  "validation_failed",
  "rate_limited",
  "conflict",
  /** The action needs a recent sign-in (deleting the account); sign in again, then retry. */
  "reauthentication_required",
  "internal",
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
    /** Field path (dot-joined) to messages, only for validation_failed. */
    fields: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
