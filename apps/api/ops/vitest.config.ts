import { defineConfig } from "vitest/config";

// Operations scripts run in Node (CI, an owner's shell), not in the Workers runtime.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    environment: "node",
    include: ["*.test.ts"],
  },
});
