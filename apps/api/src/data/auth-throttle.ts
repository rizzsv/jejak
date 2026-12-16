import { authThrottle } from "@vaaleant/db";
import { sql } from "drizzle-orm";
import type { Database } from "../app-env";
import type { QuotaResult } from "../auth";

/**
 * Fixed-window counter in one atomic upsert, so concurrent requests cannot both pass the limit.
 * SQLite evaluates every SET expression against the old row, so both CASEs see the same window.
 */
export async function consumeThrottle(
  db: Database,
  key: string,
  limit: { max: number; windowSeconds: number },
  now: number = Date.now(),
): Promise<QuotaResult> {
  const windowMs = limit.windowSeconds * 1000;
  const expiredBefore = now - windowMs;

  const [row] = await db
    .insert(authThrottle)
    .values({ key, count: 1, windowStart: new Date(now) })
    .onConflictDoUpdate({
      target: authThrottle.key,
      set: {
        count: sql`CASE WHEN ${authThrottle.windowStart} <= ${expiredBefore} THEN 1 ELSE ${authThrottle.count} + 1 END`,
        windowStart: sql`CASE WHEN ${authThrottle.windowStart} <= ${expiredBefore} THEN excluded.window_start ELSE ${authThrottle.windowStart} END`,
      },
    })
    .returning({ count: authThrottle.count, windowStart: authThrottle.windowStart });

  if (row === undefined) {
    throw new Error(`Throttle upsert returned no row for key ${key}`);
  }
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((row.windowStart.getTime() + windowMs - now) / 1000),
  );
  return { allowed: row.count <= limit.max, retryAfterSeconds };
}

/** Per-user key for the write limit (RIZ-89). User ids are opaque, so they are stored as is. */
export function writeThrottleKey(userId: string): string {
  return `write:${userId}`;
}

/** Stable, non-reversible key so the table never stores email addresses. */
export async function emailThrottleKey(purpose: string, email: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email.trim().toLowerCase()),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${purpose}:${hex}`;
}
