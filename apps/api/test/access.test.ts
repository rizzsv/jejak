import * as schema from "@vaaleant/db";
import { projectSchema } from "@vaaleant/shared";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { writeThrottleKey } from "../src/data/auth-throttle";
import { WRITE_LIMIT } from "../src/middleware";
import { asUser, createTestApp, db, unique } from "./helpers";

const { app, request, signIn } = createTestApp();

/** Routes that answer without a session on purpose (DECISIONS #36: deploy check). */
const PUBLIC_V1_ROUTES = new Set(["GET /api/v1/health"]);

const SAMPLE_PARAMS: Record<string, string> = {
  key: "OWN",
  number: "1",
  id: "00000000000000000000000000",
  itemId: "00000000000000000000000000",
  versionId: "00000000000000000000000000",
};

/** Every concrete route under /api/v1, read from the app itself so new routes are covered too. */
function v1Routes(): { method: string; path: string }[] {
  const seen = new Set<string>();
  return app.routes
    .filter((route) => route.method !== "ALL" && route.path.startsWith("/api/v1/"))
    .map((route) => ({
      method: route.method,
      path: route.path.replace(/:(\w+)/g, (_, name: string) => SAMPLE_PARAMS[name] ?? "x"),
    }))
    .filter((route) => {
      const id = `${route.method} ${route.path}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

describe("every /api/v1 route needs a session (RIZ-88)", () => {
  const routes = v1Routes().filter((r) => !PUBLIC_V1_ROUTES.has(`${r.method} ${r.path}`));

  it("finds the routes to check", () => {
    // Guards against the list silently becoming empty if routing changes.
    expect(routes.length).toBeGreaterThan(25);
  });

  it.each(v1Routes().filter((r) => !PUBLIC_V1_ROUTES.has(`${r.method} ${r.path}`)))(
    "$method $path answers 401 without a session",
    async ({ method, path }) => {
      const response = await request(path, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(method === "GET" ? {} : { body: "{}" }),
      });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: "unauthorized" } });
    },
  );
});

describe("server decides ownership, not the client (mass assignment)", () => {
  let owner: { cookie: string; userId: string };
  let other: { cookie: string; userId: string };

  beforeAll(async () => {
    owner = await signIn(`${unique("mass-owner")}@example.com`);
    other = await signIn(`${unique("mass-other")}@example.com`);
  });

  it("ignores userId, id and server-managed fields in a create request", async () => {
    const call = asUser(request, owner.cookie);
    const created = await call("POST", "/api/v1/projects", {
      name: "Proyek titipan",
      key: "TTP",
      userId: other.userId,
      id: "attacker-chosen-id",
      status: "archived",
      cardSeq: 999,
      lastCommitAt: "2020-01-01T00:00:00.000Z",
    });
    expect(created.status).toBe(201);
    const body = projectSchema.parse(created.body);
    expect(body).toMatchObject({ key: "TTP", status: "active", lastCommitAt: null });
    expect(body.id).not.toBe("attacker-chosen-id");

    const row = await db.query.project.findFirst({ where: eq(schema.project.id, body.id) });
    expect(row).toMatchObject({ userId: owner.userId, cardSeq: 0 });
    expect((await asUser(request, other.cookie)("GET", "/api/v1/projects/TTP")).status).toBe(404);
  });
});

describe("write rate limit (RIZ-89)", () => {
  it(`allows ${String(WRITE_LIMIT.max)} writes per minute per user, then answers 429 with Retry-After`, async () => {
    const user = await signIn(`${unique("writer")}@example.com`);
    const other = await signIn(`${unique("writer-other")}@example.com`);
    const call = asUser(request, user.cookie);

    // Fill the window as if the user had just made the maximum number of writes.
    await db.insert(schema.authThrottle).values({
      key: writeThrottleKey(user.userId),
      count: WRITE_LIMIT.max,
      windowStart: new Date(),
    });

    const response = await request("/api/v1/projects", {
      method: "POST",
      headers: { Cookie: user.cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Satu lagi", key: "SLG" }),
    });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: { code: "rate_limited" } });
    const retryAfter = Number(response.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(WRITE_LIMIT.windowSeconds);
    expect(await db.query.project.findFirst({ where: eq(schema.project.key, "SLG") })).toBe(
      undefined,
    );

    // Reads still work, and the limit is per user.
    expect((await call("GET", "/api/v1/projects")).status).toBe(200);
    const otherWrite = await asUser(request, other.cookie)("POST", "/api/v1/projects", {
      name: "Punya orang lain",
      key: "PRL",
    });
    expect(otherWrite.status).toBe(201);
  });

  it("starts a fresh window once the minute has passed", async () => {
    const user = await signIn(`${unique("writer-later")}@example.com`);
    await db.insert(schema.authThrottle).values({
      key: writeThrottleKey(user.userId),
      count: WRITE_LIMIT.max,
      windowStart: new Date(Date.now() - (WRITE_LIMIT.windowSeconds + 1) * 1000),
    });
    const created = await asUser(request, user.cookie)("POST", "/api/v1/projects", {
      name: "Jendela baru",
      key: "JBR",
    });
    expect(created.status).toBe(201);
  });
});
