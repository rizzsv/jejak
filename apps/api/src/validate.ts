import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import type { ZodType } from "zod";
import { fieldsFromIssues, jsonError } from "./errors";

/** zValidator that answers invalid input with the shared error format and per-field messages. */
export function validate<Target extends keyof ValidationTargets, Schema extends ZodType>(
  target: Target,
  schema: Schema,
) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return jsonError(
        c,
        400,
        "validation_failed",
        "Invalid input.",
        fieldsFromIssues(result.error.issues),
      );
    }
    return undefined;
  });
}
