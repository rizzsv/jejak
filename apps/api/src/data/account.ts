import { authThrottle, user, userHint, verification } from "@vaaleant/db";
import type { Account, Hint } from "@vaaleant/shared";
import { eq, inArray, sql } from "drizzle-orm";
import type { Database } from "../app-env";
import { emailThrottleKey, writeThrottleKey } from "./auth-throttle";
import { userFilePrefix } from "./files";

const accountColumns = { id: true, name: true, email: true, image: true } as const;

export async function getAccount(db: Database, userId: string): Promise<Account | null> {
  const [found, hints] = await db.batch([
    db.query.user.findFirst({ columns: accountColumns, where: eq(user.id, userId) }),
    db.select({ hint: userHint.hint }).from(userHint).where(eq(userHint.userId, userId)),
  ]);
  if (found === undefined) return null;
  return { ...found, dismissedHints: hints.map((row) => row.hint).sort() };
}

export async function renameAccount(db: Database, userId: string, name: string): Promise<Account> {
  const [row] = await db
    .update(user)
    .set({ name, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ id: user.id });
  if (row === undefined) throw new Error("Signed-in user has no row");
  const account = await getAccount(db, userId);
  if (account === null) throw new Error("Signed-in user has no row");
  return account;
}

/** Closes a first-run hint for good (RIZ-98). Closing it again changes nothing. */
export async function dismissHint(db: Database, userId: string, hint: Hint): Promise<void> {
  await db.insert(userHint).values({ userId, hint }).onConflictDoNothing();
}

/** R2 deletes at most 1000 keys per call. */
const R2_DELETE_BATCH = 1000;

/** Deletes every object under the user's prefix (RIZ-91). Returns how many were deleted. */
export async function deleteUserFiles(bucket: R2Bucket, userId: string): Promise<number> {
  return deleteFilesWithPrefix(bucket, userFilePrefix(userId));
}

/** Deletes every object under a prefix, a listing page at a time. Returns how many went. */
export async function deleteFilesWithPrefix(bucket: R2Bucket, prefix: string): Promise<number> {
  let deleted = 0;
  let cursor: string | undefined;
  do {
    const page = await bucket.list({
      prefix,
      limit: R2_DELETE_BATCH,
      ...(cursor ? { cursor } : {}),
    });
    const keys = page.objects.map((object) => object.key);
    if (keys.length > 0) {
      await bucket.delete(keys);
      deleted += keys.length;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor !== undefined);
  return deleted;
}

/**
 * Rows that point at the user without a foreign key, so the cascade from `user` misses them:
 * throttle counters keyed by the user's id or hashed email, and unused magic links for the email.
 * (Projects, sessions, accounts and everything under a project go with the user row.)
 */
export async function deleteUnlinkedAuthRows(
  db: Database,
  userId: string,
  email: string,
): Promise<void> {
  await db
    .delete(authThrottle)
    .where(
      inArray(authThrottle.key, [
        writeThrottleKey(userId),
        await emailThrottleKey("magic-link", email),
      ]),
    );
  // Magic link values are Better Auth's JSON payload; other verification rows may not be JSON.
  await db
    .delete(verification)
    .where(
      sql`CASE WHEN json_valid(${verification.value}) THEN lower(json_extract(${verification.value}, '$.email')) END = ${email.toLowerCase()}`,
    );
}
