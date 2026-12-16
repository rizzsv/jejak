import { describe, expect, it } from "vitest";
import { separationProblems } from "./env-separation";
import type { ResolvedConfig } from "./env-separation";
import { readWranglerEnvironments } from "./read-wrangler";

const good: ResolvedConfig = {
  local: { name: "jejak", d1: ["jejak-local"], r2: ["jejak-files-local"] },
  preview: {
    name: "jejak-preview",
    d1: ["jejak-preview"],
    r2: ["jejak-files-preview"],
    previews: { d1: ["jejak-preview"], r2: ["jejak-files-preview"] },
  },
  production: {
    name: "jejak-production",
    d1: ["jejak-production"],
    r2: ["jejak-files-production"],
  },
};

describe("environment separation (RIZ-66, RIZ-69)", () => {
  it("holds for the repository's wrangler.jsonc as Wrangler resolves it", () => {
    const resolved = readWranglerEnvironments();
    expect(separationProblems(resolved)).toEqual([]);
    expect(resolved.production.r2).toEqual(["jejak-files-production"]);
    expect(resolved.preview.previews?.r2).toEqual(["jejak-files-preview"]);
  });

  it("accepts a correctly separated config", () => {
    expect(separationProblems(good)).toEqual([]);
  });

  it("rejects a pull request Preview bound to the production bucket", () => {
    const leaking = structuredClone(good);
    leaking.preview.previews = { d1: ["jejak-preview"], r2: ["jejak-files-production"] };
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
    onProduction.production.previews = { d1: ["jejak-production"], r2: ["jejak-files-production"] };
    expect(separationProblems(onProduction).join()).toContain("production: no `previews` block");
  });
});
