import type * as schema from "@vaaleant/db";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { Auth } from "./auth";
import type { AppConfig } from "./config";

export type Database = DrizzleD1Database<typeof schema>;

export interface AppEnv {
  Bindings: Env;
  Variables: {
    config: AppConfig;
    db: Database;
    requestId: string;
    /** Builds the Better Auth instance on first use in this request. */
    getAuth: () => Auth;
  };
}

/** Context after requireUser: the signed-in user's id is always present. */
export interface AuthedEnv extends AppEnv {
  Variables: AppEnv["Variables"] & { userId: string };
}
