import { betterAuth } from "better-auth";
import type { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import type { AppConfig } from "./config";
import type { Mailer } from "./mailer";

export const AUTH_BASE_PATH = "/api/auth";
export const MAGIC_LINK_TTL_SECONDS = 15 * 60;

/** Per-email limit for magic link requests (RIZ-86): 5 per 15 minutes. */
export const MAGIC_LINK_EMAIL_LIMIT = { max: 5, windowSeconds: 15 * 60 } as const;

/**
 * Per-IP limits, stored in D1 (`rate_limit` table) so every isolate shares the counters.
 * Better Auth answers 429 with an X-Retry-After header; app.ts also sets Retry-After.
 */
export const AUTH_RATE_LIMIT = {
  window: 10,
  max: 100,
  customRules: {
    "/sign-in/magic-link": { window: 15 * 60, max: 10 },
    "/sign-in/social": { window: 60, max: 10 },
    "/magic-link/verify": { window: 60, max: 10 },
  },
} as const;

export interface QuotaResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface AuthDependencies {
  config: AppConfig;
  database: ReturnType<typeof drizzleAdapter>;
  mailer: Mailer;
  /** Counts a magic link request for this email and says whether it is allowed. */
  consumeMagicLinkQuota: (email: string) => Promise<QuotaResult>;
  /** Removes what the user owns outside the user row's cascade (R2 files, throttle rows). */
  deleteUserData: (user: { id: string; email: string }) => Promise<void>;
}

/**
 * Better Auth endpoints that stay closed over HTTP. Account changes go through /api/v1/account
 * (RIZ-91): Zod validation, the shared error format, and deleting needs the email typed out.
 * The server still calls these through auth.api, which disabledPaths does not affect.
 */
export const DISABLED_AUTH_PATHS = ["/delete-user", "/delete-user/callback", "/update-user"];

export function createAuth({
  config,
  database,
  mailer,
  consumeMagicLinkQuota,
  deleteUserData,
}: AuthDependencies) {
  // A provider is on only when both its values are set (config.ts enforces the pair).
  const socialProviders = {
    ...(config.GITHUB_CLIENT_ID !== undefined && config.GITHUB_CLIENT_SECRET !== undefined
      ? { github: { clientId: config.GITHUB_CLIENT_ID, clientSecret: config.GITHUB_CLIENT_SECRET } }
      : {}),
    ...(config.GOOGLE_CLIENT_ID !== undefined && config.GOOGLE_CLIENT_SECRET !== undefined
      ? { google: { clientId: config.GOOGLE_CLIENT_ID, clientSecret: config.GOOGLE_CLIENT_SECRET } }
      : {}),
  };

  return betterAuth({
    appName: "Jejak",
    baseURL: config.BETTER_AUTH_URL,
    basePath: AUTH_BASE_PATH,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(config.BETTER_AUTH_URL).origin],
    database,
    socialProviders,
    disabledPaths: DISABLED_AUTH_PATHS,
    user: {
      deleteUser: {
        enabled: true,
        // Runs after Better Auth's fresh-session check and before the user row is deleted, so a
        // refused delete leaves the files in place. The row's cascade then removes D1 data.
        beforeDelete: async (user) => {
          await deleteUserData({ id: user.id, email: user.email });
        },
      },
    },
    account: {
      // Same email from another provider signs in to the same user (RIZ-85), but only when the
      // provider says the email is verified AND the existing user verified it too (Better Auth's
      // requireLocalEmailVerified, default true, kept explicit). Otherwise the callback answers
      // error=account_not_linked and nothing is linked: no takeover through an unverified email.
      accountLinking: { enabled: true, requireLocalEmailVerified: true },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
    rateLimit: { enabled: true, storage: "database", ...AUTH_RATE_LIMIT },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_TTL_SECONDS,
        sendMagicLink: async ({ email, url }) => {
          const quota = await consumeMagicLinkQuota(email);
          if (!quota.allowed) {
            throw new APIError(
              "TOO_MANY_REQUESTS",
              { code: "rate_limited", message: "Too many sign-in links requested for this email." },
              { "Retry-After": String(quota.retryAfterSeconds) },
            );
          }
          await mailer.sendMagicLink({ to: email, url });
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
