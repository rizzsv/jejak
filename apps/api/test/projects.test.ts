import { apiErrorSchema, projectListResponseSchema, projectSchema } from "@vaaleant/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestApp, insertProject, unique } from "./helpers";

const { request, signIn } = createTestApp();

let owner: { cookie: string; userId: string };
let stranger: { cookie: string; userId: string };

beforeAll(async () => {
  owner = await signIn(`${unique("owner")}@example.com`);
  stranger = await signIn(`${unique("stranger")}@example.com`);
  await insertProject(owner.userId, { key: "OWN", name: "Milik owner" });
  await insertProject(stranger.userId, { key: "OTH", name: "Milik orang lain" });
});

async function errorCode(response: Response) {
  return apiErrorSchema.parse(await response.json()).error;
}

describe("GET /api/v1/projects/:key", () => {
  it("returns the signed-in user's project", async () => {
    const response = await request("/api/v1/projects/OWN", { headers: { Cookie: owner.cookie } });
    expect(response.status).toBe(200);
    const body = projectSchema.parse(await response.json());
    expect(body).toMatchObject({
      key: "OWN",
      name: "Milik owner",
      status: "active",
      lastCommitAt: null,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 401 without a session", async () => {
    const response = await request("/api/v1/projects/OWN");
    expect(response.status).toBe(401);
    expect((await errorCode(response)).code).toBe("unauthorized");
  });

  it("answers 401 for a forged session cookie", async () => {
    const response = await request("/api/v1/projects/OWN", {
      headers: { Cookie: "better-auth.session_token=forged.value" },
    });
    expect(response.status).toBe(401);
  });

  it("answers 404 for another user's project, same as a missing one", async () => {
    const foreign = await request("/api/v1/projects/OTH", { headers: { Cookie: owner.cookie } });
    const missing = await request("/api/v1/projects/NOPE", { headers: { Cookie: owner.cookie } });
    expect(foreign.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await errorCode(foreign)).toEqual(await errorCode(missing));
  });

  it("answers 400 with field errors for an invalid key", async () => {
    const response = await request("/api/v1/projects/web", { headers: { Cookie: owner.cookie } });
    expect(response.status).toBe(400);
    const error = await errorCode(response);
    expect(error.code).toBe("validation_failed");
    expect(Object.keys(error.fields ?? {})).toEqual(["key"]);
  });
});

describe("GET /api/v1/projects", () => {
  it("pages through only the user's own projects, most recent commit first", async () => {
    const user = await signIn(`${unique("pager")}@example.com`);
    const day = 24 * 60 * 60 * 1000;
    const base = Date.UTC(2026, 11, 1);
    await insertProject(user.userId, { key: "AAA", lastCommitAt: new Date(base + 3 * day) });
    await insertProject(user.userId, { key: "BBB", lastCommitAt: new Date(base + 1 * day) });
    await insertProject(user.userId, { key: "CCC", lastCommitAt: new Date(base + 2 * day) });
    await insertProject(user.userId, { key: "DDD" });
    await insertProject(user.userId, { key: "EEE" });
    await insertProject(user.userId, { key: "ARC", status: "archived" });

    const keys: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query = new URLSearchParams({ limit: "2" });
      if (cursor !== null) query.set("cursor", cursor);
      const response = await request(`/api/v1/projects?${query.toString()}`, {
        headers: { Cookie: user.cookie },
      });
      expect(response.status).toBe(200);
      const page = projectListResponseSchema.parse(await response.json());
      expect(page.items.length).toBeLessThanOrEqual(2);
      keys.push(...page.items.map((item) => item.key));
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor !== null && pages < 10);

    expect(pages).toBe(3);
    // Committed projects by date, then never-committed ones (newest id first).
    expect(keys).toEqual(["AAA", "CCC", "BBB", "EEE", "DDD"]);
  });

  it("lists archived projects only when asked", async () => {
    const user = await signIn(`${unique("archiver")}@example.com`);
    await insertProject(user.userId, { key: "LIV" });
    await insertProject(user.userId, { key: "OLD", status: "archived" });
    const response = await request("/api/v1/projects?status=archived", {
      headers: { Cookie: user.cookie },
    });
    const page = projectListResponseSchema.parse(await response.json());
    expect(page.items.map((item) => item.key)).toEqual(["OLD"]);
  });

  it("answers 401 without a session", async () => {
    const response = await request("/api/v1/projects");
    expect(response.status).toBe(401);
  });

  it.each([
    ["limit=0", "limit"],
    ["limit=51", "limit"],
    ["status=deleted", "status"],
    ["cursor=not-a-cursor", "cursor"],
    [`cursor=${btoa(JSON.stringify({ l: 1, i: "x" }))}`, "cursor"],
  ])("answers 400 for %s", async (query, field) => {
    const response = await request(`/api/v1/projects?${query}`, {
      headers: { Cookie: owner.cookie },
    });
    expect(response.status).toBe(400);
    const error = await errorCode(response);
    expect(error.code).toBe("validation_failed");
    expect(Object.keys(error.fields ?? {})).toContain(field);
  });
});

describe("GET /api/v1/health", () => {
  it("returns the build version without a session", async () => {
    const response = await request("/api/v1/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", version: "test" });
  });
});
