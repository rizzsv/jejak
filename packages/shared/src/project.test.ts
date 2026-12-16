import { describe, expect, it } from "vitest";
import { projectKeySchema, projectListQuerySchema } from "./project";

describe("projectKeySchema", () => {
  it.each(["WEB", "JJK", "A1", "API2X"])("accepts %s", (key) => {
    expect(projectKeySchema.safeParse(key).success).toBe(true);
  });

  it.each(["", "W", "web", "1AB", "TOOLONG", "WE-B", "WEB "])("rejects %j", (key) => {
    expect(projectKeySchema.safeParse(key).success).toBe(false);
  });
});

describe("projectListQuerySchema", () => {
  it("defaults to active projects, 20 per page", () => {
    expect(projectListQuerySchema.parse({})).toEqual({ status: "active", limit: 20 });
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
