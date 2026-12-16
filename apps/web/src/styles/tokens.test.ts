// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Recomputes WCAG 2.x contrast for every token pair the UI uses, in light and dark, straight from
 * app.css (RIZ-73). Text needs 4.5:1; focus rings, input borders and label dots are non-text
 * graphics and need 3:1 (WCAG 1.4.11). docs/design/COLOR_TOKENS.md lists the same pairs.
 */
const css = readFileSync(new URL("./app.css", import.meta.url), "utf8");
function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block in app.css`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const vars = new Map<string, string>();
  for (const match of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name && value) vars.set(name, value.trim());
  }
  return vars;
}

const light = block(":root,\n.light");
const dark = new Map([...light, ...block(".dark")]);

function resolve(vars: Map<string, string>, name: string): string {
  let value = vars.get(name);
  for (let depth = 0; value?.startsWith("var(--") && depth < 5; depth++) {
    value = vars.get(value.slice(6, -1));
  }
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`--${name} does not resolve to a hex color (got ${String(value)})`);
  }
  return value;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const TEXT = 4.5;
const GRAPHIC = 3;

/** [foreground token, background token, minimum ratio] */
const pairs: [string, string, number][] = [
  ["foreground", "background", TEXT],
  ["foreground", "surface", TEXT],
  ["foreground", "muted", TEXT],
  ["muted-foreground", "background", TEXT],
  ["muted-foreground", "surface", TEXT],
  ["muted-foreground", "muted", TEXT],
  ["primary-foreground", "primary", TEXT],
  ["primary", "background", TEXT],
  ["primary", "surface", TEXT],
  ["secondary-foreground", "secondary", TEXT],
  ["accent-foreground", "accent", TEXT],
  ["destructive-foreground", "destructive", TEXT],
  ["destructive", "background", TEXT],
  ["destructive", "surface", TEXT],
  ["destructive", "destructive-subtle", TEXT],
  ["success", "background", TEXT],
  ["success", "success-subtle", TEXT],
  ["warning", "background", TEXT],
  ["warning", "warning-subtle", TEXT],
  ["info", "background", TEXT],
  ["info", "info-subtle", TEXT],
  ["ring", "background", GRAPHIC],
  ["ring", "surface", GRAPHIC],
  ["input", "background", GRAPHIC],
  ["input", "surface", GRAPHIC],
  ...["slate", "teal", "amber", "rose", "green", "sky", "orange", "pink"].flatMap(
    (tag): [string, string, number][] =>
      ["background", "surface", "muted"].map((bg): [string, string, number] => [
        `tag-${tag}`,
        bg,
        GRAPHIC,
      ]),
  ),
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast", (_mode, vars) => {
  it.each(pairs)("%s on %s is at least %s:1", (fg, bg, min) => {
    expect(contrast(resolve(vars, fg), resolve(vars, bg))).toBeGreaterThanOrEqual(min);
  });
});

/** Perceptual distance (ΔE in OKLab, ×100) so status colors stay recognizable as different. */
function oklab(hex: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function deltaE(a: string, b: string): number {
  const [l1, a1, b1] = oklab(a);
  const [l2, a2, b2] = oklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) * 100;
}

const STATUS = ["info", "success", "warning", "destructive"];
const MIN_STATUS_DISTANCE = 12;
const statusPairs = STATUS.flatMap((a, i) =>
  STATUS.slice(i + 1).map((b): [string, string] => [a, b]),
);

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme status colors", (_mode, vars) => {
  it.each(statusPairs)(`%s and %s are at least ΔE ${String(MIN_STATUS_DISTANCE)} apart`, (a, b) => {
    expect(deltaE(resolve(vars, a), resolve(vars, b))).toBeGreaterThanOrEqual(MIN_STATUS_DISTANCE);
  });
});

describe("brand color (approved 2026-12-16, DECISIONS.md #49)", () => {
  it("is blue #1d4ed8 in light and #60a5fa in dark; change only with the owner's approval", () => {
    // eslint-disable-next-line no-restricted-syntax -- asserting the approved brand values
    expect(resolve(light, "primary")).toBe("#1d4ed8");
    // eslint-disable-next-line no-restricted-syntax -- asserting the approved brand values
    expect(resolve(dark, "primary")).toBe("#60a5fa");
  });
});

describe("token rules", () => {
  it("defines every light token in dark too", () => {
    const darkOnly = block(".dark");
    const colorTokens = [...light.keys()].filter((name) => !name.startsWith("duration"));
    const missing = colorTokens.filter((name) => {
      const value = light.get(name) ?? "";
      return !value.startsWith("var(--") && !darkOnly.has(name);
    });
    expect(missing).toEqual([]);
  });

  it("has no gradients", () => {
    expect(css).not.toMatch(/gradient\(/);
  });
});
