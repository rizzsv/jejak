import * as schema from "@vaaleant/db";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import { createMiddleware } from "hono/factory";
import type { AppEnv, AuthedEnv } from "./app-env";
import { createAuth, MAGIC_LINK_EMAIL_LIMIT } from "./auth";
import type { Auth } from "./auth";
import { ConfigError, parseConfig } from "./config";
import { deleteUnlinkedAuthRows, deleteUserFiles } from "./data/account";
import { consumeThrottle, emailThrottleKey, writeThrottleKey } from "./data/auth-throttle";
import { jsonError } from "./errors";
import { log } from "./log";
import type { AppConfig } from "./config";
import type { Mailer } from "./mailer";

export interface AppDependencies {
  createMailer: (config: AppConfig) => Mailer;
}

/**
 * Validates configuration and prepares per-request services. Workers have no startup hook,
 * so config is validated on each request (a handful of string checks).
 */
export function requestContext(deps: AppDependencies) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const requestId = c.req.header("cf-ray") ?? crypto.randomUUID();
    c.set("requestId", requestId);

    let config: AppConfig;
    try {
      config = parseConfig(c.env as unknown as Record<string, unknown>);
    } catch (error) {
      if (error instanceof ConfigError) {
        log("error", "config.invalid", { requestId, issues: error.issues });
        return jsonError(c, 500, "internal", "Server is not configured correctly.");
      }
      throw error;
    }

    const db = drizzle(c.env.DB, { schema });
    let auth: Auth | undefined;
    c.set("config", config);
    c.set("db", db);
    c.set("getAuth", () => {
      auth ??= createAuth({
        config,
        database: drizzleAdapter(db, { provider: "sqlite", schema }),
        mailer: deps.createMailer(config),
        consumeMagicLinkQuota: async (email) =>
          consumeThrottle(db, await emailThrottleKey("magic-link", email), MAGIC_LINK_EMAIL_LIMIT),
        deleteUserData: async (user) => {
          const files = await deleteUserFiles(c.env.FILES, user.id);
          await deleteUnlinkedAuthRows(db, user.id, user.email);
          log("info", "account.deleted_data", { requestId, files });
        },
      });
      return auth;
    });
    await next();
    return undefined;
  });
}

/** 401 unless the request carries a valid session. Puts the user id on the context. */
export const requireUser = createMiddleware<AuthedEnv>(async (c, next) => {
  const session = await c.var.getAuth().api.getSession({ headers: c.req.raw.headers });
  if (session === null) {
    return jsonError(c, 401, "unauthorized", "Sign in required.");
  }
  c.set("userId", session.user.id);
  await next();
  return undefined;
});

/**
 * Per-user limit on writes under /api/v1 (RIZ-89). Counted in D1 (one atomic upsert), not with the
 * Workers Rate Limiting binding: that binding's plan and billing could not be verified (DECISIONS
 * #75). 120 per minute leaves room for document autosave (one save per second at most).
 */
export const WRITE_LIMIT = { max: 120, windowSeconds: 60 } as const;

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const limitWrites = createMiddleware<AuthedEnv>(async (c, next) => {
  if (!READ_METHODS.has(c.req.method)) {
    const quota = await consumeThrottle(c.var.db, writeThrottleKey(c.var.userId), WRITE_LIMIT);
    if (!quota.allowed) {
      c.header("Retry-After", String(quota.retryAfterSeconds));
      return jsonError(c, 429, "rate_limited", "Too many changes in a short time.");
    }
  }
  await next();
  return undefined;
});
