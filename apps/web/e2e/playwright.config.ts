import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(process.env.CI);
const webDir = path.resolve(import.meta.dirname, "..");

/**
 * E2E against the local stack: `wrangler dev` (API + D1/R2 in Miniflare) on :8787 and Vite on
 * :5173, exactly like `pnpm dev`. The Worker serves apps/web/dist, so run `pnpm build` once first
 * (CI does). See README "Tests".
 */
export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  globalSetup: "./global-setup.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  outputDir: path.join(webDir, "test-results"),
  reporter: isCI
    ? [["list"], ["html", { open: "never", outputFolder: path.join(webDir, "playwright-report") }]]
    : "list",
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    locale: "id-ID",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-webkit", use: { ...devices["iPhone 13"] } },
  ],
  webServer: [
    {
      command: "pnpm -C ../api dev",
      cwd: webDir,
      url: "http://localhost:8787/api/v1/health",
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
    {
      command: "pnpm dev",
      cwd: webDir,
      url: "http://localhost:5173",
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
  ],
});
