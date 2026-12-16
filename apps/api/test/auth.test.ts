import * as schema from "@vaaleant/db";
import { env } from "cloudflare:workers";
import { eq, like } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { AUTH_RATE_LIMIT, MAGIC_LINK_EMAIL_LIMIT } from "../src/auth";
import { createTestApp, db, unique, uniqueIp } from "./helpers";

const { request, requestMagicLink, signIn, outbox } = createTestApp();

describe("magic link sign-in", () => {
  it("creates an httpOnly, SameSite=Lax session cookie that get-session accepts", async () => {
    const email = `${unique("login")}@example.com`;
    await requestMagicLink(email);
    const message = outbox.findLast((item) => item.to === email);
    expect(message?.url).toMatch(/^http:\/\/localhost:5173\/api\/auth\/magic-link\/verify\?token=/);

    const link = new URL(message?.url ?? "");
    const verified = await request(link.pathname + link.search, { redirect: "manual" });
    expect(verified.status).toBe(302);
    const sessionCookie = verified.headers.getSetCookie().find((c) => c.includes("session_token"));
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(sessionCookie).toMatch(/SameSite=Lax/i);

    const cookie = sessionCookie?.split(";")[0] ?? "";
    const session = await request("/api/auth/get-session", { headers: { Cookie: cookie } });
    expect(session.status).toBe(200);
    expect(await session.json()).toMatchObject({ user: { email, emailVerified: true } });
  });

  it("keeps magic links valid for 15 minutes", async () => {
    const email = `${unique("ttl")}@example.com`;
    const before = Date.now();
    await requestMagicLink(email);
    // The stored value is Better Auth's own payload; only rely on it containing the email.
    const rows = await db
      .select()
      .from(schema.verification)
      .where(like(schema.verification.value, `%${email}%`));
    const latest = rows.at(-1);
    expect(latest).toBeDefined();
    const ttl = (latest?.expiresAt.getTime() ?? 0) - before;
    expect(ttl).toBeGreaterThan(14 * 60 * 1000);
    expect(ttl).toBeLessThanOrEqual(15 * 60 * 1000 + 5000);
  });

  it("rejects a link the second time it is used", async () => {
    const email = `${unique("reuse")}@example.com`;
    await signIn(email);
    const message = outbox.findLast((item) => item.to === email);
    const link = new URL(message?.url ?? "");
    const reused = await request(link.pathname + link.search, { redirect: "manual" });
    expect(reused.status).toBe(302);
    expect(reused.headers.getSetCookie().some((c) => c.includes("session_token="))).toBe(false);
    expect(reused.headers.get("Location")).toMatch(/error=/);
  });

  it("refuses sign-in requests from another origin", async () => {
    const response = await request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ email: `${unique("csrf")}@example.com`, callbackURL: "/" }),
    });
    expect(response.status).toBe(403);
  });
});

describe("rate limits", () => {
  it(`allows ${MAGIC_LINK_EMAIL_LIMIT.max} links per email per 15 minutes, then answers 429`, async () => {
    const email = `${unique("flood")}@example.com`;
    for (let i = 0; i < MAGIC_LINK_EMAIL_LIMIT.max; i++) {
      const ok = await requestMagicLink(email, uniqueIp());
      expect(ok.status).toBe(200);
    }
    const blocked = await requestMagicLink(email, uniqueIp());
    expect(blocked.status).toBe(429);
    const retryAfter = Number(blocked.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(MAGIC_LINK_EMAIL_LIMIT.windowSeconds);
    expect(outbox.filter((item) => item.to === email)).toHaveLength(MAGIC_LINK_EMAIL_LIMIT.max);
  });

  it("limits magic link requests per IP across different emails", async () => {
    const ip = uniqueIp();
    const { max } = AUTH_RATE_LIMIT.customRules["/sign-in/magic-link"];
    for (let i = 0; i < max; i++) {
      const ok = await requestMagicLink(`${unique("ip")}@example.com`, ip);
      expect(ok.status).toBe(200);
    }
    const blocked = await requestMagicLink(`${unique("ip")}@example.com`, ip);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});

describe("API errors", () => {
  it("answers unknown API routes with the JSON error format", async () => {
    const response = await request("/api/v1/does-not-exist");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("refuses to serve with invalid configuration and does not leak values", async () => {
    const broken = { ...env, BETTER_AUTH_SECRET: "too-short-secret-value" };
    const response = await request("/api/v1/health", {}, broken);
    expect(response.status).toBe(500);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ error: { code: "internal" } });
    expect(text).not.toContain("too-short-secret-value");
    expect(text).not.toMatch(/at .*\.ts/);
  });

  it("sets security headers on API responses", async () => {
    const response = await request("/api/v1/health");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
});

describe("sessions end when they should (RIZ-84)", () => {
  it("sign-out invalidates the session on the server, not only the cookie", async () => {
    const { cookie } = await signIn(`${unique("signout")}@example.com`);
    const before = await request("/api/v1/projects", { headers: { Cookie: cookie } });
    expect(before.status).toBe(200);

    const out = await request("/api/auth/sign-out", {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(out.status).toBe(200);

    // A copy of the old cookie (stolen or cached) no longer works.
    const after = await request("/api/v1/projects", { headers: { Cookie: cookie } });
    expect(after.status).toBe(401);
  });

  it("refuses an expired session", async () => {
    const { cookie, userId } = await signIn(`${unique("expired")}@example.com`);
    await db
      .update(schema.session)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.session.userId, userId));
    const response = await request("/api/v1/projects", { headers: { Cookie: cookie } });
    expect(response.status).toBe(401);
  });
});

describe("magic link safety (RIZ-86)", () => {
  it("refuses an expired link and sets no session", async () => {
    const email = `${unique("late")}@example.com`;
    await requestMagicLink(email);
    await db
      .update(schema.verification)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(like(schema.verification.value, `%${email}%`));
    const link = new URL(outbox.findLast((item) => item.to === email)?.url ?? "");
    const response = await request(link.pathname + link.search, { redirect: "manual" });
    expect(response.status).toBe(302);
    expect(response.headers.getSetCookie().some((c) => c.includes("session_token="))).toBe(false);
    expect(response.headers.get("Location")).toMatch(/error=/);
  });

  it.each([
    ["callbackURL", "https://evil.example/steal"],
    ["errorCallbackURL", "https://evil.example/steal"],
    ["callbackURL", "//evil.example/steal"],
  ])("refuses %s pointing to another origin (%s): no open redirect", async (field, url) => {
    const email = `${unique("redirect")}@example.com`;
    const response = await request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, callbackURL: "/", [field]: url }),
    });
    expect(response.status).toBe(403);
    expect(outbox.some((item) => item.to === email)).toBe(false);
  });

  it("does not put the link or token in the API response", async () => {
    const email = `${unique("noleak")}@example.com`;
    const response = await requestMagicLink(email);
    const text = await response.text();
    const token = new URL(outbox.findLast((item) => item.to === email)?.url ?? "").searchParams.get(
      "token",
    );
    expect(token).toBeTruthy();
    expect(text).not.toContain(token ?? "missing");
  });
});
