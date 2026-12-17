import * as schema from "@vaaleant/db";
import { accountSchema, apiErrorSchema } from "@vaaleant/shared";
import { env } from "cloudflare:workers";
import { eq, inArray, like } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { emailThrottleKey, writeThrottleKey } from "../src/data/auth-throttle";
import { userFilePrefix } from "../src/data/files";
import {
  asUser,
  createTestApp,
  db,
  insertCard,
  insertColumn,
  insertProject,
  unique,
} from "./helpers";

const { request, requestMagicLink, signIn } = createTestApp();

/** One user with a row in every table a user can own, plus files in R2. */
async function userWithEverything(prefix: string) {
  const email = `${unique(prefix)}@example.com`;
  const session = await signIn(email);
  const project = await insertProject(session.userId, { key: "ALL" });
  const column = await insertColumn(project.id);
  const card = await insertCard(project.id, { number: 1, columnId: column.id });
  const [label] = await db
    .insert(schema.label)
    .values({ projectId: project.id, name: "infra" })
    .returning();
  await db.insert(schema.cardLabel).values({ cardId: card.id, labelId: label?.id ?? "" });
  await db.insert(schema.checklistItem).values({ cardId: card.id, text: "Cek", position: "a0" });
  const [doc] = await db
    .insert(schema.document)
    .values({ projectId: project.id, type: "prd", title: "PRD" })
    .returning();
  await db.insert(schema.documentVersion).values({
    documentId: doc?.id ?? "",
    authorId: session.userId,
    format: "markdown",
    content: "# PRD",
  });
  await db.insert(schema.cardDocument).values({ cardId: card.id, documentId: doc?.id ?? "" });
  await db.insert(schema.progressCommit).values({
    projectId: project.id,
    cardId: card.id,
    done: "Form login",
    lastPosition: "auth.ts",
    nextStep: "Tes",
  });
  // A write counter and an unused magic link: rows tied to the user without a foreign key.
  await db.insert(schema.authThrottle).values({
    key: writeThrottleKey(session.userId),
    count: 1,
    windowStart: new Date(),
  });
  await requestMagicLink(email);
  await db.insert(schema.userHint).values({ userId: session.userId, hint: "commit-progress" });

  const prefix_ = userFilePrefix(session.userId);
  for (const name of ["a.png", "b.png", "c.pdf"]) {
    await env.FILES.put(`${prefix_}p/${project.id}/${name}`, "bytes");
  }
  return { ...session, email, projectId: project.id };
}

async function remainingRows(user: { userId: string; email: string; projectId: string }) {
  const p = user.projectId;
  const count = async (rows: Promise<unknown[]>) => (await rows).length;
  return {
    user: await count(db.select().from(schema.user).where(eq(schema.user.id, user.userId))),
    session: await count(
      db.select().from(schema.session).where(eq(schema.session.userId, user.userId)),
    ),
    account: await count(
      db.select().from(schema.account).where(eq(schema.account.userId, user.userId)),
    ),
    verification: await count(
      db
        .select()
        .from(schema.verification)
        .where(like(schema.verification.value, `%${user.email}%`)),
    ),
    throttle: await count(
      db
        .select()
        .from(schema.authThrottle)
        .where(
          inArray(schema.authThrottle.key, [
            writeThrottleKey(user.userId),
            await emailThrottleKey("magic-link", user.email),
          ]),
        ),
    ),
    hint: await count(
      db.select().from(schema.userHint).where(eq(schema.userHint.userId, user.userId)),
    ),
    project: await count(
      db.select().from(schema.project).where(eq(schema.project.userId, user.userId)),
    ),
    column: await count(
      db.select().from(schema.boardColumn).where(eq(schema.boardColumn.projectId, p)),
    ),
    card: await count(db.select().from(schema.card).where(eq(schema.card.projectId, p))),
    label: await count(db.select().from(schema.label).where(eq(schema.label.projectId, p))),
    document: await count(
      db.select().from(schema.document).where(eq(schema.document.projectId, p)),
    ),
    commit: await count(
      db.select().from(schema.progressCommit).where(eq(schema.progressCommit.projectId, p)),
    ),
    files: (await env.FILES.list({ prefix: userFilePrefix(user.userId) })).objects.length,
  };
}

async function errorOf(response: Response) {
  return apiErrorSchema.parse(await response.json()).error;
}

describe("account profile (RIZ-91)", () => {
  let me: { cookie: string; userId: string };
  const email = `${unique("profile")}@example.com`;

  beforeAll(async () => {
    me = await signIn(email);
  });

  it("returns only the signed-in user's own account", async () => {
    const response = await asUser(request, me.cookie)("GET", "/api/v1/account");
    expect(response.status).toBe(200);
    expect(accountSchema.parse(response.body)).toMatchObject({ id: me.userId, email });
  });

  it("renames the display name, trimmed, and ignores fields it does not own", async () => {
    const call = asUser(request, me.cookie);
    const response = await call("PATCH", "/api/v1/account", {
      name: "  Rina Pratama  ",
      email: "someone-else@example.com",
      emailVerified: false,
      image: "https://evil.example/x.png",
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: "Rina Pratama", email });
    const row = await db.query.user.findFirst({ where: eq(schema.user.id, me.userId) });
    expect(row).toMatchObject({ name: "Rina Pratama", email, emailVerified: true, image: null });
  });

  it.each([
    ["", "Isi nama tampilan."],
    ["x".repeat(81), "Nama tampilan paling panjang 80 karakter."],
  ])("answers a field error for the name %j", async (name, message) => {
    const response = await asUser(request, me.cookie)("PATCH", "/api/v1/account", { name });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: "validation_failed", fields: { name: [message] } },
    });
  });

  it("keeps Better Auth's own account endpoints closed over HTTP", async () => {
    for (const path of ["/api/auth/update-user", "/api/auth/delete-user"]) {
      const response = await request(path, {
        method: "POST",
        headers: { Cookie: me.cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Lewat pintu belakang" }),
      });
      expect(response.status).toBe(404);
    }
    const row = await db.query.user.findFirst({ where: eq(schema.user.id, me.userId) });
    expect(row?.name).not.toBe("Lewat pintu belakang");
  });
});

describe("sign out everywhere (RIZ-91)", () => {
  it("revokes every session of the user, on every device", async () => {
    const email = `${unique("devices")}@example.com`;
    const laptop = await signIn(email);
    const phone = await signIn(email);
    const someoneElse = await signIn(`${unique("bystander")}@example.com`);

    const revoked = await request("/api/auth/revoke-sessions", {
      method: "POST",
      headers: { Cookie: phone.cookie, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(revoked.status).toBe(200);

    for (const cookie of [laptop.cookie, phone.cookie]) {
      const response = await request("/api/v1/account", { headers: { Cookie: cookie } });
      expect(response.status).toBe(401);
    }
    const sessions = await db
      .select()
      .from(schema.session)
      .where(eq(schema.session.userId, laptop.userId));
    expect(sessions).toEqual([]);
    // Other users keep their sessions.
    expect(
      (await request("/api/v1/account", { headers: { Cookie: someoneElse.cookie } })).status,
    ).toBe(200);
  });
});

describe("delete account (RIZ-91)", () => {
  it("refuses when the typed email does not match, and deletes nothing", async () => {
    const user = await userWithEverything("wrong-email");
    const response = await asUser(request, user.cookie)("POST", "/api/v1/account/delete", {
      email: "not-me@example.com",
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: {
        code: "validation_failed",
        fields: { email: ["Email tidak sama dengan email akun kamu."] },
      },
    });
    const left = await remainingRows(user);
    expect(left).toMatchObject({ user: 1, project: 1, files: 3 });
  });

  it("asks for a fresh sign-in when the session is older than a day, and deletes nothing", async () => {
    const user = await userWithEverything("stale");
    await db
      .update(schema.session)
      .set({ createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) })
      .where(eq(schema.session.userId, user.userId));
    const response = await request("/api/v1/account/delete", {
      method: "POST",
      headers: { Cookie: user.cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email }),
    });
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("reauthentication_required");
    expect(await remainingRows(user)).toMatchObject({ user: 1, project: 1, card: 1, files: 3 });
  });

  it("removes every row of the user in D1 and every object under the user's prefix in R2", async () => {
    const user = await userWithEverything("leaver");
    const other = await userWithEverything("stayer");

    const response = await request("/api/v1/account/delete", {
      method: "POST",
      headers: { Cookie: user.cookie, "Content-Type": "application/json" },
      // Case and spaces do not matter when typing the email.
      body: JSON.stringify({ email: ` ${user.email.toUpperCase()} ` }),
    });
    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie().some((c) => /session_token=;|Max-Age=0/i.test(c))).toBe(
      true,
    );

    expect(await remainingRows(user)).toEqual({
      user: 0,
      session: 0,
      account: 0,
      verification: 0,
      throttle: 0,
      hint: 0,
      project: 0,
      column: 0,
      card: 0,
      label: 0,
      document: 0,
      commit: 0,
      files: 0,
    });
    // The old cookie no longer works.
    expect((await request("/api/v1/account", { headers: { Cookie: user.cookie } })).status).toBe(
      401,
    );

    // Nothing of another user is touched (R2 and D1 isolation).
    expect(await remainingRows(other)).toMatchObject({
      user: 1,
      session: 1,
      hint: 1,
      project: 1,
      column: 1,
      card: 1,
      label: 1,
      document: 1,
      commit: 1,
      files: 3,
    });
  });

  it("needs a session", async () => {
    const response = await request("/api/v1/account/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "anyone@example.com" }),
    });
    expect(response.status).toBe(401);
  });
});
