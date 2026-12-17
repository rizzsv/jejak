import { describe, expect, it } from "vitest";
import {
  deleteColumnQuerySchema,
  formatCardRef,
  parseCardRef,
  updateColumnInputSchema,
} from "./board";

describe("card IDs (RIZ-108, ADR 0007)", () => {
  it("formats KEY-NUMBER", () => {
    expect(formatCardRef("JJK", 12)).toBe("JJK-12");
  });

  it("reads an ID in any case, with spaces around it", () => {
    expect(parseCardRef("JJK-12")).toEqual({ projectKey: "JJK", number: 12 });
    expect(parseCardRef("  jjk-12 ")).toEqual({ projectKey: "JJK", number: 12 });
    expect(parseCardRef("W2-7")).toEqual({ projectKey: "W2", number: 7 });
  });

  it("refuses anything that is not a card ID", () => {
    for (const value of [
      "",
      "JJK",
      "JJK-",
      "JJK-0",
      "JJK-012",
      "J-1",
      "TOOLONG-1",
      "1JK-1",
      "JJK-1-2",
      "JJK 12",
      "JJK-1234567890",
    ]) {
      expect(parseCardRef(value), value).toBeNull();
    }
  });
});

describe("column inputs (RIZ-99)", () => {
  it("needs afterId and beforeId together, and something to change", () => {
    expect(updateColumnInputSchema.safeParse({ name: "QA" }).success).toBe(true);
    expect(updateColumnInputSchema.safeParse({ afterId: null, beforeId: "b" }).success).toBe(true);
    expect(updateColumnInputSchema.safeParse({ afterId: "a" }).success).toBe(false);
    expect(updateColumnInputSchema.safeParse({}).success).toBe(false);
    expect(updateColumnInputSchema.safeParse({ name: "  " }).success).toBe(false);
  });

  it("takes an optional destination for the cards of a deleted column", () => {
    expect(deleteColumnQuerySchema.parse({})).toEqual({});
    expect(deleteColumnQuerySchema.parse({ moveCardsTo: "col" })).toEqual({ moveCardsTo: "col" });
    expect(deleteColumnQuerySchema.safeParse({ moveCardsTo: "" }).success).toBe(false);
  });
});
