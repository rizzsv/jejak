import * as schema from "@vaaleant/db";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import { createMiddleware } from "hono/factory";
import type { AppEnv, AuthedEnv } from "./app-env";
import { createAuth, MAGIC_LINK_EMAIL_LIMIT } from "./auth";
import type { Auth } from "./auth";
import { ConfigError, parseConfig } from "./config";
import { consumeThrottle, emailThrottleKey } from "./data/auth-throttle";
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
