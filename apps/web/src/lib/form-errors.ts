import type { z } from "zod";
import { ApiRequestError } from "./api";

export type FieldErrors = Partial<Record<string, string>>;

/** First message per top-level field of a Zod error. */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && result[field] === undefined) result[field] = issue.message;
  }
  return result;
}

/** Field errors from a 400 `validation_failed` / 409 answer, or an empty object. */
export function apiFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiRequestError)) return {};
  const result: FieldErrors = {};
  for (const [field, messages] of Object.entries(error.fields)) {
    if (messages[0] !== undefined) result[field] = messages[0];
  }
  return result;
}

/** True when the keyboard event is Ctrl+Enter or Cmd+Enter (submit from a textarea). */
export function isSubmitShortcut(event: { key: string; ctrlKey: boolean; metaKey: boolean }) {
  return event.key === "Enter" && (event.ctrlKey || event.metaKey);
}
