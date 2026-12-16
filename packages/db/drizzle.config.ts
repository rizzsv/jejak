import { defineConfig } from "drizzle-kit";

// Generates SQL migrations only. They are applied with `wrangler d1 migrations apply`
// (see apps/api package.json), never with drizzle-kit push.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/schema/index.ts",
  out: "./migrations",
});
