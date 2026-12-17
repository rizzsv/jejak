import { describe, expect, it } from "vitest";
import {
  createProjectInputSchema,
  projectKeySchema,
  projectListQuerySchema,
  suggestProjectKey,
  updateProjectInputSchema,
} from "./project";
import { progressCommitInputSchema } from "./progress";
import { moveCardInputSchema, updateCardInputSchema } from "./board";

describe("projectKeySchema", () => {
  it.each(["WEB", "JJK", "A1", "API2X"])("accepts %s", (key) => {
    expect(projectKeySchema.safeParse(key).success).toBe(true);
  });

  it.each(["", "W", "web", "1AB", "TOOLONG", "WE-B", "WEB "])("rejects %j", (key) => {
    expect(projectKeySchema.safeParse(key).success).toBe(false);
  });
});

describe("projectListQuerySchema", () => {
  it("defaults to active projects in the recent order, 20 per page", () => {
    expect(projectListQuerySchema.parse({})).toEqual({
      status: "active",
      sort: "recent",
      limit: 20,
    });
  });

  it("coerces limit from a query string", () => {
    expect(projectListQuerySchema.parse({ limit: "5" }).limit).toBe(5);
  });

  it.each([
    { limit: "0" },
    { limit: "51" },
    { limit: "abc" },
    { status: "deleted" },
    { cursor: "" },
  ])("rejects %j", (query) => {
    expect(projectListQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe("suggestProjectKey", () => {
  it.each([
    ["Vaaleant Web", "VW"],
    ["Jejak", "JEJ"],
    ["War Tiket & Flash Sale", "WTFS"],
    ["Satu dua tiga empat lima enam", "SDTEL"],
    ["Évaluasi", "EVA"],
    ["X", "XX"],
  ])("%s → %s", (name, key) => {
    expect(suggestProjectKey(name)).toBe(key);
  });

  it.each(["", "   ", "123 abc", "!!!"])("gives no key for %j", (name) => {
    expect(suggestProjectKey(name)).toBeNull();
  });
});

describe("progressCommitInputSchema", () => {
  it("trims text and stores an empty blocker as null", () => {
    expect(
      progressCommitInputSchema.parse({
        done: "  Login selesai ",
        lastPosition: "auth.ts",
        nextStep: "Test",
        blocker: "   ",
      }),
    ).toEqual({ done: "Login selesai", lastPosition: "auth.ts", nextStep: "Test", blocker: null });
  });

  it("rejects missing required fields with Indonesian messages", () => {
    const result = progressCommitInputSchema.safeParse({
      done: " ",
      lastPosition: "",
      nextStep: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Yang selesai wajib diisi.",
      "Posisi terakhir wajib diisi.",
      "Langkah berikutnya wajib diisi.",
    ]);
  });

  it("caps each field at 2000 characters", () => {
    const long = "a".repeat(2001);
    expect(
      progressCommitInputSchema.safeParse({ done: long, lastPosition: "x", nextStep: "y" }).success,
    ).toBe(false);
  });
});

describe("board inputs", () => {
  it("accepts a move to the top of an empty column", () => {
    expect(moveCardInputSchema.parse({ columnId: "c1", afterId: null, beforeId: null })).toEqual({
      columnId: "c1",
      afterId: null,
      beforeId: null,
    });
  });

  it("rejects a due date that is not YYYY-MM-DD", () => {
    expect(updateCardInputSchema.safeParse({ dueDate: "31/12/2026" }).success).toBe(false);
    expect(updateCardInputSchema.safeParse({ dueDate: "2026-12-31" }).success).toBe(true);
  });
});

describe("createProjectInputSchema", () => {
  it("trims the description and stores an empty one as null", () => {
    expect(createProjectInputSchema.parse({ name: "A", description: "  x  " }).description).toBe(
      "x",
    );
    expect(createProjectInputSchema.parse({ name: "A", description: "  " }).description).toBeNull();
    expect(
      createProjectInputSchema.safeParse({ name: "A", description: "x".repeat(501) }).success,
    ).toBe(false);
  });
});

describe("updateProjectInputSchema", () => {
  it("needs at least one change and strips fields that cannot change", () => {
    expect(updateProjectInputSchema.safeParse({}).success).toBe(false);
    expect(
      updateProjectInputSchema.parse({ name: " B ", key: "HACK", status: "archived" }),
    ).toEqual({
      name: "B",
    });
    expect(updateProjectInputSchema.parse({ description: null })).toEqual({ description: null });
    expect(updateProjectInputSchema.safeParse({ color: "purple" }).success).toBe(false);
  });
});
