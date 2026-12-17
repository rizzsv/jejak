import * as schema from "@vaaleant/db";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { expect } from "vitest";
import { createApp } from "../src/app";
import type { MagicLinkMessage } from "../src/mailer";

export const APP_ORIGIN = "http://localhost:5173";

export const db = drizzle(env.DB, { schema });

let counter = 0;
/** Unique per call so tests never share rate-limit buckets or rows. */
export function unique(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export function uniqueIp(): string {
  counter += 1;
  return `10.${(counter >> 16) & 255}.${(counter >> 8) & 255}.${counter & 255}`;
}

/** App wired like production except the mailer, which records magic links instead of sending. */
export function createTestApp() {
  const outbox: MagicLinkMessage[] = [];
  const app = createApp({
    createMailer: () => ({
      sendMagicLink: (message) => {
        outbox.push(message);
        return Promise.resolve();
      },
    }),
  });

  function request(path: string, init: RequestInit & { ip?: string } = {}, bindings: Env = env) {
    const headers = new Headers(init.headers);
    if (!headers.has("Origin")) headers.set("Origin", APP_ORIGIN);
    headers.set("cf-connecting-ip", init.ip ?? uniqueIp());
    return app.request(path, { ...init, headers }, bindings);
  }

  function requestMagicLink(email: string, ip?: string) {
    return request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, callbackURL: "/" }),
      ...(ip === undefined ? {} : { ip }),
    });
  }

  /** Signs in through the real magic link flow and returns the Cookie header to reuse. */
  async function signIn(email: string): Promise<{ cookie: string; userId: string }> {
    const sent = await requestMagicLink(email);
    expect(sent.status).toBe(200);
    const message = outbox.findLast((item) => item.to === email);
    if (message === undefined) throw new Error(`No magic link captured for ${email}`);

    const link = new URL(message.url);
    const verified = await request(link.pathname + link.search, { redirect: "manual" });
    expect(verified.status).toBe(302);
    const cookie = verified.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .filter((value): value is string => value !== undefined && value.includes("session_token"))
      .join("; ");
    expect(cookie).not.toBe("");

    const found = await db.query.user.findFirst({ where: eq(schema.user.email, email) });
    if (found === undefined) throw new Error(`User ${email} was not created`);
    return { cookie, userId: found.id };
  }

  return { app, outbox, request, requestMagicLink, signIn };
}

/*
 * Test data factories: the one place that knows the minimum valid row for each table. Every
 * factory takes overrides and returns the inserted row. Sign-in through the real flow lives in
 * createTestApp().signIn; use insertUser only when a test needs a user without a session.
 */

export async function insertUser(values: Partial<typeof schema.user.$inferInsert> = {}) {
  const [row] = await db
    .insert(schema.user)
    .values({
      id: schema.createId(),
      name: "Test user",
      email: `${unique("user")}@example.com`,
      ...values,
    })
    .returning();
  if (row === undefined) throw new Error("user insert returned no row");
  return row;
}

export async function insertProject(
  userId: string,
  values: Partial<typeof schema.project.$inferInsert> & { key: string },
) {
  const [row] = await db
    .insert(schema.project)
    .values({ userId, name: `Project ${values.key}`, ...values })
    .returning();
  if (row === undefined) throw new Error("insert returned no row");
  return row;
}

export async function insertColumn(
  projectId: string,
  values: Partial<typeof schema.boardColumn.$inferInsert> = {},
) {
  const [row] = await db
    .insert(schema.boardColumn)
    .values({ projectId, name: "To do", position: "a0", ...values })
    .returning();
  if (row === undefined) throw new Error("column insert returned no row");
  return row;
}

export async function insertCard(
  projectId: string,
  values: Partial<typeof schema.card.$inferInsert> & { number: number },
) {
  const [row] = await db
    .insert(schema.card)
    .values({ projectId, title: `Card ${String(values.number)}`, position: "a0", ...values })
    .returning();
  if (row === undefined) throw new Error("card insert returned no row");
  return row;
}

/** JSON requests as one signed-in user: `call("POST", "/api/v1/…", body)` → status + parsed body. */
export function asUser(request: ReturnType<typeof createTestApp>["request"], cookie: string) {
  return async function call(method: string, path: string, body?: unknown) {
    const response = await request(path, {
      method,
      headers: {
        Cookie: cookie,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: text === "" ? null : (JSON.parse(text) as unknown) };
  };
}
