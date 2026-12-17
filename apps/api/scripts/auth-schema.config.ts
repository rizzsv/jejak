/**
 * Input for the Better Auth CLI only (`pnpm --filter @vaaleant/api auth:schema`), which writes
 * packages/db/src/schema/auth.ts. The CLI reads the adapter type and the plugin list from this
 * instance to decide which tables to generate. It never connects to a database or sends email,
 * so the values below are inert. Re-run the script after changing plugins in src/auth.ts.
 */
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuth } from "../src/auth";

export const auth = createAuth({
  config: {
    ENVIRONMENT: "development",
    BETTER_AUTH_SECRET: "schema-generation-only-not-a-real-secret-0000",
    BETTER_AUTH_URL: "http://localhost:5173",
    GITHUB_CLIENT_ID: undefined,
    GITHUB_CLIENT_SECRET: undefined,
    GOOGLE_CLIENT_ID: undefined,
    GOOGLE_CLIENT_SECRET: undefined,
    RESEND_API_KEY: undefined,
    MAIL_FROM: "schema@localhost.invalid",
    BUILD_VERSION: "schema",
  },
  database: drizzleAdapter({}, { provider: "sqlite" }),
  mailer: {
    sendMagicLink: () => Promise.reject(new Error("The schema generator never sends email")),
  },
  consumeMagicLinkQuota: () =>
    Promise.reject(new Error("The schema generator never handles sign-in requests")),
  deleteUserData: () => Promise.reject(new Error("The schema generator never deletes users")),
});
