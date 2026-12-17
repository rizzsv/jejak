import { projectSortSchema } from "@vaaleant/shared";
import type { ProjectSort } from "@vaaleant/shared";
import { z } from "zod";

/**
 * Position after the last row of a page, for keyset pagination in each dashboard order (RIZ-95).
 * It carries the order it was made for, so a cursor from one order is refused in another.
 */
export interface ProjectCursor {
  sort: ProjectSort;
  /** last_commit_at in epoch ms, or null for projects without a commit. */
  lastCommitAt: number | null;
  /** updated_at in epoch ms. */
  updatedAt: number;
  /** Lower-cased name, the "name" order's sort value. */
  name: string;
  id: string;
}

const cursorPayloadSchema = z.object({
  s: projectSortSchema,
  l: z.number().int().nonnegative().nullable(),
  u: z.number().int().nonnegative(),
  n: z.string().max(200),
  i: z.string().regex(/^[0-9A-Z]{26}$/),
});

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): string {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function encodeProjectCursor(cursor: ProjectCursor): string {
  return toBase64Url(
    JSON.stringify({
      s: cursor.sort,
      l: cursor.lastCommitAt,
      u: cursor.updatedAt,
      n: cursor.name,
      i: cursor.id,
    }),
  );
}

/** Opaque cursor string -> position. Anything that does not decode is a validation error. */
export const projectCursorSchema = z.string().transform((value, ctx): ProjectCursor => {
  try {
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(fromBase64Url(value)));
    if (parsed.success) {
      const { s, l, u, n, i } = parsed.data;
      return { sort: s, lastCommitAt: l, updatedAt: u, name: n, id: i };
    }
  } catch {
    // Malformed base64 or JSON: reported below as an invalid cursor.
  }
  ctx.addIssue({ code: "custom", message: "Invalid cursor." });
  return z.NEVER;
});
