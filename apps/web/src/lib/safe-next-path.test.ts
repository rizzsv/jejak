import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it.each([
    ["/p/WEB/board", "/p/WEB/board"],
    ["/p/WEB/docs?x=1#top", "/p/WEB/docs?x=1#top"],
    ["/", "/"],
  ])("keeps the same-origin path %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    ["https://evil.example/p", "absolute URL"],
    ["//evil.example/p", "protocol-relative URL"],
    ["/\\evil.example", "backslash trick"],
    ["javascript:alert(1)", "script URL"],
    ["p/WEB", "relative path"],
    ["/login?next=/x", "login loop"],
    ["/p\n/x", "control character"],
    ["", "empty string"],
  ])("rejects %s (%s)", (input) => {
    expect(safeNextPath(input)).toBeNull();
  });

  it("rejects non-strings", () => {
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(42)).toBeNull();
  });
});
