import { z } from "zod";

export interface ProjectCursor {
  /** last_commit_at in epoch ms, or null for projects without a commit. */
  lastCommitAt: number | null;
  id: string;
}

const cursorPayloadSchema = z.object({
  l: z.number().int().nonnegative().nullable(),
  i: z.string().regex(/^[0-9A-Z]{26}$/),
});

function toBase64Url(text: string): string {
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  return atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}

export function encodeProjectCursor(cursor: ProjectCursor): string {
  return toBase64Url(JSON.stringify({ l: cursor.lastCommitAt, i: cursor.id }));
}

/** Opaque cursor string -> position. Anything that does not decode is a validation error. */
export const projectCursorSchema = z.string().transform((value, ctx): ProjectCursor => {
  try {
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(fromBase64Url(value)));
    if (parsed.success) return { lastCommitAt: parsed.data.l, id: parsed.data.i };
  } catch {
    // Malformed base64 or JSON: reported below as an invalid cursor.
  }
  ctx.addIssue({ code: "custom", message: "Invalid cursor." });
  return z.NEVER;
});
