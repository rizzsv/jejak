// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cn } from "./cn";

/**
 * tailwind-merge only resolves conflicts between classes whose values it knows. A custom token
 * missing from cn.ts makes both classes survive and the stylesheet order decides, so an override
 * such as `lg:w-3xl` on a `lg:w-panel` component silently loses (found on the version panel).
 */
const css = readFileSync(new URL("../styles/app.css", import.meta.url), "utf8");
const tokens = (prefix: string) =>
  [...css.matchAll(new RegExp(`--${prefix}-([\\w-]+):`, "g"))]
    .map((match) => match[1])
    .filter((name): name is string => name !== undefined && name !== "*");

describe("cn knows every design token", () => {
  it.each(tokens("spacing"))("spacing %s merges with a later width", (name) => {
    expect(cn(`w-${name}`, "w-3xl")).toBe("w-3xl");
    expect(cn(`lg:h-${name}`, "lg:h-4")).toBe("lg:h-4");
  });

  it.each(tokens("radius"))("radius %s merges with a later radius", (name) => {
    expect(cn(`rounded-${name}`, "rounded-none")).toBe("rounded-none");
  });

  it("lets a caller widen the side panel", () => {
    expect(cn("lg:w-panel", "lg:w-3xl")).toBe("lg:w-3xl");
  });
});
