/// <reference types="node" />
/// <reference types="vitest/config" />
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { z } from "zod";

// Dev-server only settings, read from apps/web/.env (see .env.example). The browser bundle
// needs no env vars because the SPA and the API share one origin.
const devEnvSchema = z.object({
  API_DEV_ORIGIN: z.url().default("http://localhost:8787"),
});

export default defineConfig(({ mode }) => {
  const parsed = devEnvSchema.safeParse(loadEnv(mode, import.meta.dirname, ""));
  if (!parsed.success) {
    throw new Error(
      `Invalid apps/web/.env: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }

  return {
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    server: {
      port: 5173,
      strictPort: true,
      // Same-origin in dev too: the browser talks to :5173, Vite forwards /api to `wrangler dev`.
      proxy: { "/api": { target: parsed.data.API_DEV_ORIGIN } },
    },
    build: {
      sourcemap: false,
    },
    test: {
      environment: "jsdom",
      include: ["src/**/*.test.{ts,tsx}"],
    },
  };
});
