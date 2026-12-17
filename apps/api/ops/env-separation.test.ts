import { describe, expect, it } from "vitest";
import { separationProblems } from "./env-separation";
import type { ResolvedConfig } from "./env-separation";
import { readWranglerEnvironments } from "./read-wrangler";

const good: ResolvedConfig = {
  local: {
    name: "jejak",
    d1: ["jejak-local"],
    r2: ["jejak-files-local"],
    vars: ["ENVIRONMENT", "BETTER_AUTH_URL"],
  },
  preview: {
    name: "jejak-preview",
    d1: ["jejak-preview"],
    r2: ["jejak-files-preview"],
    vars: ["ENVIRONMENT"],
    previews: { d1: ["jejak-preview"], r2: ["jejak-files-preview"], vars: ["ENVIRONMENT"] },
  },
  production: {
    name: "jejak-production",
    d1: ["jejak-production"],
    r2: ["jejak-files-production"],
    vars: ["ENVIRONMENT"],
  },
};

describe("environment separation (RIZ-66, RIZ-69)", () => {
  it("holds for the repository's wrangler.jsonc as Wrangler resolves it", () => {
    const resolved = readWranglerEnvironments();
    expect(separationProblems(resolved)).toEqual([]);
    expect(resolved.production.r2).toEqual(["jejak-files-production"]);
    expect(resolved.preview.previews?.r2).toEqual(["jejak-files-preview"]);
    // The Wrangler warning about BETTER_AUTH_URL on env.preview is expected: local sets it,
    // preview gets it per deploy (see PER_DEPLOY_VARS).
    expect(resolved.local.vars).toContain("BETTER_AUTH_URL");
    expect(resolved.preview.vars).not.toContain("BETTER_AUTH_URL");
  });

  it("rejects a BETTER_AUTH_URL written into the preview config", () => {
    const fixed = structuredClone(good);
    fixed.preview.vars = ["ENVIRONMENT", "BETTER_AUTH_URL"];
    expect(separationProblems(fixed)).toEqual([
      "preview: BETTER_AUTH_URL must come from --var on each deploy, not wrangler.jsonc",
    ]);
    const inPreviews = structuredClone(good);
    if (inPreviews.preview.previews) inPreviews.preview.previews.vars.push("BETTER_AUTH_URL");
    expect(separationProblems(inPreviews)).toHaveLength(1);
  });

  it("accepts a correctly separated config", () => {
    expect(separationProblems(good)).toEqual([]);
  });

  it("rejects a pull request Preview bound to the production bucket", () => {
    const leaking = structuredClone(good);
    leaking.preview.previews = {
      d1: ["jejak-preview"],
      r2: ["jejak-files-production"],
      vars: ["ENVIRONMENT"],
    };
    expect(separationProblems(leaking)).toEqual(
      expect.arrayContaining([
        "preview previews binds production resource jejak-files-production",
        "preview previews: R2 must be the preview bucket",
      ]),
    );
  });

  it("rejects preview sharing the production database", () => {
    const shared = structuredClone(good);
    shared.preview.d1 = ["jejak-production"];
    expect(separationProblems(shared)).toContain(
      "preview binds production resource jejak-production",
    );
  });

  it("rejects a preview environment without a previews block", () => {
    const missing = structuredClone(good);
    missing.preview.previews = undefined;
    expect(separationProblems(missing).join()).toContain("missing `previews` block");
  });

  it("rejects Previews configured on the production Worker", () => {
    const onProduction = structuredClone(good);
    onProduction.production.previews = {
      d1: ["jejak-production"],
      r2: ["jejak-files-production"],
      vars: [],
    };
    expect(separationProblems(onProduction).join()).toContain("production: no `previews` block");
  });
});
