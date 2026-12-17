import * as schema from "@vaaleant/db";
import {
  apiErrorSchema,
  latestProgressCommitSchema,
  progressCommitListSchema,
  progressCommitSchema,
  projectSchema,
} from "@vaaleant/shared";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestApp, db, insertCard, insertProject, unique } from "./helpers";

const { request, signIn } = createTestApp();

const commit = (n: number) => ({
  done: `Selesai ${String(n)}`,
  lastPosition: `Posisi ${String(n)}`,
  nextStep: `Berikutnya ${String(n)}`,
});

let call: ReturnType<typeof asUser>;
let strangerCall: ReturnType<typeof asUser>;
let ownerId: string;

beforeAll(async () => {
  const owner = await signIn(`${unique("committer")}@example.com`);
  const stranger = await signIn(`${unique("stranger")}@example.com`);
  ownerId = owner.userId;
  call = asUser(request, owner.cookie);
  strangerCall = asUser(request, stranger.cookie);
  await insertProject(stranger.userId, { key: "STR" });
});

async function lastCommitAt(key: string) {
  const { body } = await call("GET", `/api/v1/projects/${key}`);
  return projectSchema.parse(body).lastCommitAt;
}

describe("progress commits (RIZ-121)", () => {
  it("saves a commit and keeps last_commit_at equal to the newest commit", async () => {
    await insertProject(ownerId, { key: "CMA" });
    const first = await call("POST", "/api/v1/projects/CMA/commits", { ...commit(1), blocker: "" });
    expect(first.status).toBe(201);
    const saved = progressCommitSchema.parse(first.body);
    expect(saved).toMatchObject({ ...commit(1), blocker: null, card: null });
    expect(await lastCommitAt("CMA")).toBe(saved.createdAt);

    const second = progressCommitSchema.parse(
      (await call("POST", "/api/v1/projects/CMA/commits", commit(2))).body,
    );
    expect(await lastCommitAt("CMA")).toBe(second.createdAt);

    const latest = latestProgressCommitSchema.parse(
      (await call("GET", "/api/v1/projects/CMA/commits/latest")).body,
    );
    expect(latest.commit?.id).toBe(second.id);

    const { body } = await call("GET", "/api/v1/projects");
    const listed = (body as { items: { key: string; lastNextStep: string | null }[] }).items.find(
      (item) => item.key === "CMA",
    );
    expect(listed?.lastNextStep).toBe("Berikutnya 2");

    // Deleting the newest commit moves last_commit_at back to the one before it.
    expect((await call("DELETE", `/api/v1/projects/CMA/commits/${second.id}`)).status).toBe(204);
    expect(await lastCommitAt("CMA")).toBe(saved.createdAt);
    expect((await call("DELETE", `/api/v1/projects/CMA/commits/${saved.id}`)).status).toBe(204);
    expect(await lastCommitAt("CMA")).toBeNull();
    const empty = latestProgressCommitSchema.parse(
      (await call("GET", "/api/v1/projects/CMA/commits/latest")).body,
    );
    expect(empty.commit).toBeNull();
  });

  it("lists newest first with a cursor", async () => {
    await insertProject(ownerId, { key: "CMB" });
    for (const n of [1, 2, 3, 4, 5]) {
      await call("POST", "/api/v1/projects/CMB/commits", commit(n));
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor === null ? "" : `&cursor=${encodeURIComponent(cursor)}`;
      const page = progressCommitListSchema.parse(
        (await call("GET", `/api/v1/projects/CMB/commits?limit=2${query}`)).body,
      );
      seen.push(...page.items.map((item) => item.done));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(["Selesai 5", "Selesai 4", "Selesai 3", "Selesai 2", "Selesai 1"]);
  });

  it("links a card of the same project and rejects a card of another project", async () => {
    const own = await insertProject(ownerId, { key: "CMC" });
    const other = await insertProject(ownerId, { key: "CMD" });
    const ownCard = await insertCard(own.id, { number: 1, title: "Login" });
    const otherCard = await insertCard(other.id, { number: 1 });

    const linked = await call("POST", "/api/v1/projects/CMC/commits", {
      ...commit(1),
      cardId: ownCard.id,
    });
    expect(progressCommitSchema.parse(linked.body).card).toEqual({
      id: ownCard.id,
      number: 1,
      title: "Login",
    });

    const rejected = await call("POST", "/api/v1/projects/CMC/commits", {
      ...commit(2),
      cardId: otherCard.id,
    });
    expect(rejected.status).toBe(400);
    expect(apiErrorSchema.parse(rejected.body).error.fields).toHaveProperty("cardId");
  });

  it("answers field errors for missing text", async () => {
    await insertProject(ownerId, { key: "CME" });
    const response = await call("POST", "/api/v1/projects/CME/commits", { done: "x" });
    expect(response.status).toBe(400);
    expect(Object.keys(apiErrorSchema.parse(response.body).error.fields ?? {}).sort()).toEqual([
      "lastPosition",
      "nextStep",
    ]);
  });

  it("allows corrections for 24 hours, then the commit is locked", async () => {
    await insertProject(ownerId, { key: "CMF" });
    const fresh = progressCommitSchema.parse(
      (await call("POST", "/api/v1/projects/CMF/commits", commit(1))).body,
    );
    const edited = await call("PATCH", `/api/v1/projects/CMF/commits/${fresh.id}`, {
      nextStep: "Diperbaiki",
    });
    expect(edited.status).toBe(200);
    expect(progressCommitSchema.parse(edited.body).nextStep).toBe("Diperbaiki");

    await db
      .update(schema.progressCommit)
      .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
      .where(eq(schema.progressCommit.id, fresh.id));
    const locked = await call("PATCH", `/api/v1/projects/CMF/commits/${fresh.id}`, {
      nextStep: "Terlambat",
    });
    expect(locked.status).toBe(409);
    expect((await call("DELETE", `/api/v1/projects/CMF/commits/${fresh.id}`)).status).toBe(409);
  });

  it("keeps commits private to their owner", async () => {
    await insertProject(ownerId, { key: "CMG" });
    const own = progressCommitSchema.parse(
      (await call("POST", "/api/v1/projects/CMG/commits", commit(1))).body,
    );
    // Through the owner's key: the project is not the stranger's, so 404.
    expect((await strangerCall("GET", "/api/v1/projects/CMG/commits")).status).toBe(404);
    expect((await strangerCall("POST", "/api/v1/projects/CMG/commits", commit(2))).status).toBe(
      404,
    );
    // Through the stranger's own project: the commit id does not exist there.
    expect(
      (await strangerCall("PATCH", `/api/v1/projects/STR/commits/${own.id}`, { done: "x" })).status,
    ).toBe(404);
    expect((await strangerCall("DELETE", `/api/v1/projects/STR/commits/${own.id}`)).status).toBe(
      404,
    );
  });

  it("refuses writes to an archived project", async () => {
    await insertProject(ownerId, { key: "CMH", status: "archived" });
    expect((await call("POST", "/api/v1/projects/CMH/commits", commit(1))).status).toBe(409);
    expect((await call("GET", "/api/v1/projects/CMH/commits")).status).toBe(200);
  });
});
