import type { ApiError, ApiErrorCode } from "@vaaleant/shared";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export function errorBody(
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string[]>,
): ApiError {
  return { error: fields === undefined ? { code, message } : { code, message, fields } };
}

export function jsonError<Status extends ContentfulStatusCode>(
  c: Context,
  status: Status,
  code: ApiErrorCode,
  message: string,
  fields?: Record<string, string[]>,
) {
  return c.json(errorBody(code, message, fields), status);
}

/** Groups validation issues by dot-joined field path, e.g. { cursor: ["Invalid cursor"] }. */
export function fieldsFromIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

export function codeForStatus(status: number): ApiErrorCode {
  if (status === 400 || status === 422) return "validation_failed";
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 429) return "rate_limited";
  return "internal";
}
