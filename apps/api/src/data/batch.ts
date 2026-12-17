import type { Database } from "../app-env";

type Statement = Parameters<Database["batch"]>[0][number];

/**
 * Runs statements as one D1 batch (one transaction: all or nothing). Takes a plain array, which
 * db.batch does not accept because it wants at least one statement in its type.
 */
export async function runBatch(db: Database, statements: Statement[]): Promise<unknown[]> {
  const [first, ...rest] = statements;
  if (first === undefined) return [];
  return db.batch([first, ...rest]);
}
