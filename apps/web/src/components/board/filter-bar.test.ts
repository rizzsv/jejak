import type { CardSummary } from "@vaaleant/shared";
import { describe, expect, it } from "vitest";
import { cardNumberFromParam, boardSearchSchema } from "@/lib/board-search";
import { hasFilters, matchesFilters } from "./filter-bar";

function card(overrides: Partial<CardSummary>): CardSummary {
  return {
    id: "id",
    number: 12,
    columnId: "col",
    title: "Login dengan GitHub",
    priority: "none",
    dueDate: null,
    position: "a0",
    labelIds: [],
    checklist: { done: 0, total: 0 },
    documentCount: 0,
    excerpt: "",
    ...overrides,
  };
}

describe("board filters (RIZ-107)", () => {
  it("matches text in the title, the description excerpt and the ID", () => {
    const item = card({ excerpt: "Pakai OAuth callback di Worker" });
    for (const q of ["github", "LOGIN", "oauth", "12", "JJK-12", "jjk-1", "jjk"]) {
      expect(matchesFilters(item, { q }, "JJK"), q).toBe(true);
    }
    for (const q of ["google", "1", "JJK-13", "WTK-12"]) {
      expect(matchesFilters(item, { q }, "JJK"), q).toBe(false);
    }
  });

  it("is OR inside one filter type and AND across types", () => {
    const ui = card({ labelIds: ["ui"], priority: "high" });
    const api = card({ labelIds: ["api"], priority: "low" });
    const both = { label: ["ui", "api"] };
    expect(matchesFilters(ui, both, "JJK")).toBe(true);
    expect(matchesFilters(api, both, "JJK")).toBe(true);
    expect(matchesFilters(ui, { ...both, priority: ["high"] }, "JJK")).toBe(true);
    expect(matchesFilters(api, { ...both, priority: ["high"] }, "JJK")).toBe(false);
    expect(matchesFilters(ui, { ...both, priority: ["high"], q: "tidak ada" }, "JJK")).toBe(false);
    expect(matchesFilters(api, { priority: ["high", "low"] }, "JJK")).toBe(true);
  });

  it("knows when any filter is on", () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ q: "   " })).toBe(false);
    expect(hasFilters({ label: ["x"] })).toBe(true);
    expect(hasFilters({ priority: ["urgent"] })).toBe(true);
  });

  it("filters 500 cards in well under 50 ms", () => {
    const cards = Array.from({ length: 500 }, (_, index) =>
      card({
        id: String(index),
        number: index + 1,
        title: `Card nomor ${String(index)} untuk uji kecepatan filter board`,
        excerpt: "x".repeat(1000),
        labelIds: index % 3 === 0 ? ["ui"] : ["api"],
        priority: index % 2 === 0 ? "high" : "low",
      }),
    );
    const filters = { q: "kecepatan", label: ["ui", "docs"], priority: ["high" as const] };
    matchesFilters(cards[0] ?? card({}), filters, "JJK"); // warm up
    const runs = 20;
    const started = performance.now();
    let matched = 0;
    for (let run = 0; run < runs; run += 1) {
      matched = cards.filter((item) => matchesFilters(item, filters, "JJK")).length;
    }
    const perRun = (performance.now() - started) / runs;
    expect(matched).toBe(84);
    expect(perRun).toBeLessThan(50);
  });
});

describe("board URL (RIZ-105, RIZ-107)", () => {
  it("reads the card as an ID, a bare number from older links still works", () => {
    expect(boardSearchSchema.parse({ card: "jjk-12" }).card).toBe("JJK-12");
    expect(boardSearchSchema.parse({ card: 12 }).card).toBe("12");
    expect(cardNumberFromParam("JJK-12", "JJK")).toBe(12);
    expect(cardNumberFromParam("12", "JJK")).toBe(12);
    expect(cardNumberFromParam("WTK-12", "JJK")).toBeNull();
    expect(cardNumberFromParam("nonsense", "JJK")).toBeNull();
    expect(cardNumberFromParam("0", "JJK")).toBeNull();
  });

  it("keeps several labels and priorities, and reads a single old value as a list", () => {
    expect(boardSearchSchema.parse({ label: "ui", priority: "high" })).toMatchObject({
      label: ["ui"],
      priority: ["high"],
    });
    expect(boardSearchSchema.parse({ label: ["ui", "api", "ui"] }).label).toEqual(["ui", "api"]);
    expect(boardSearchSchema.parse({ label: [] }).label).toBeUndefined();
    expect(boardSearchSchema.parse({ priority: ["nope"] }).priority).toBeUndefined();
  });
});
