import { describe, expect, it } from "vitest";
import { formatRelativeDate, isStale } from "./format-date";

describe("formatRelativeDate", () => {
  const now = new Date(2026, 11, 16, 15, 0, 0);

  it("says today and yesterday in Indonesian", () => {
    expect(formatRelativeDate(new Date(2026, 11, 16, 8, 0).toISOString(), now)).toBe("hari ini");
    expect(formatRelativeDate(new Date(2026, 11, 15, 23, 0).toISOString(), now)).toBe("kemarin");
  });

  it("counts days within a month", () => {
    expect(formatRelativeDate(new Date(2026, 11, 11).toISOString(), now)).toBe("5 hari yang lalu");
  });

  it("falls back to a date after 30 days", () => {
    expect(formatRelativeDate(new Date(2026, 9, 1).toISOString(), now)).toBe("1 Okt 2026");
  });
});

describe("isStale", () => {
  const now = new Date(2026, 11, 16, 15, 0, 0);

  it("is false up to 14 days and true after", () => {
    expect(isStale(new Date(2026, 11, 2, 15, 0, 0).toISOString(), now)).toBe(false);
    expect(isStale(new Date(2026, 11, 2, 14, 59, 0).toISOString(), now)).toBe(true);
    expect(isStale(new Date(2026, 11, 16, 9, 0, 0).toISOString(), now)).toBe(false);
  });
});
