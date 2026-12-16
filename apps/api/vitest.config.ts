import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Same SQL files that `wrangler d1 migrations apply` uses; applied in test/apply-migrations.ts.
  const migrations = await readD1Migrations("../../packages/db/migrations");

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // Test-only values. They override wrangler.jsonc vars and anything in .dev.vars.
          bindings: {
            ENVIRONMENT: "test",
            BETTER_AUTH_SECRET: "test-only-secret-that-is-at-least-32-characters",
            BETTER_AUTH_URL: "http://localhost:5173",
            GITHUB_CLIENT_ID: "",
            GITHUB_CLIENT_SECRET: "",
            GOOGLE_CLIENT_ID: "",
            GOOGLE_CLIENT_SECRET: "",
            RESEND_API_KEY: "",
            MAIL_FROM: "Jejak Test <test@localhost.test>",
            BUILD_VERSION: "test",
            TEST_MIGRATIONS: migrations,
          },
        },
      }),
    ],
    test: {
      // ops/ runs in Node with its own config (ops/vitest.config.ts).
      include: ["test/**/*.test.ts"],
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});
