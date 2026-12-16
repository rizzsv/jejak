import { describe, expect, it } from "vitest";
import { createId } from "./id";

describe("createId", () => {
  it("returns 26 Crockford base32 characters", () => {
    expect(createId()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("sorts by creation time", () => {
    const earlier = createId(1_700_000_000_000);
    const later = createId(1_700_000_000_001);
    expect(earlier < later).toBe(true);
  });

  it("does not repeat", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => createId(1_700_000_000_000)));
    expect(ids.size).toBe(1000);
  });
});
