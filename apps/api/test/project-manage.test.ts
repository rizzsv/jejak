import * as schema from "@vaaleant/db";
import { apiErrorSchema, projectListResponseSchema, projectSchema } from "@vaaleant/shared";
import type { Project } from "@vaaleant/shared";
import { env } from "cloudflare:workers";
import { count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { projectFilePrefix } from "../src/data/files";
import { asUser, createTestApp, db, insertCard, insertProject, unique } from "./helpers";

/*
 * Project management (RIZ-92): create with a description, rename, describe, recolor, archive,
 * restore, delete, list orders, and the In progress count. Every write is tried as a second user.
 */
const { request, signIn } = createTestApp();

let owner: { cookie: string; userId: string };
let call: ReturnType<typeof asUser>;
let strangerCall: ReturnType<typeof asUser>;

beforeAll(async () => {
  owner = await signIn(`${unique("manager")}@example.com`);
  const stranger = await signIn(`${unique("intruder")}@example.com`);
  call = asUser(request, owner.cookie);
  strangerCall = asUser(request, stranger.cookie);
});

async function create(body: Record<string, unknown>): Promise<Project> {
  const response = await call("POST", "/api/v1/projects", body);
  expect(response.status).toBe(201);
  return projectSchema.parse(response.body);
}

async function get(key: string) {
  const response = await call("GET", `/api/v1/projects/${key}`);
  return {
    status: response.status,
    project: response.status === 200 ? projectSchema.parse(response.body) : null,
  };
}

function code(body: unknown) {
  return apiErrorSchema.parse(body).error.code;
}

async function list(query: string, as = call) {
  const response = await as("GET", `/api/v1/projects?${query}`);
  expect(response.status).toBe(200);
  return projectListResponseSchema.parse(response.body);
}

describe("create", () => {
  it("stores a trimmed description, and an empty one as null", async () => {
    const described = await create({
      name: "Catatan",
      key: "CAT",
      description: "  Untuk klien A  ",
    });
    expect(described.description).toBe("Untuk klien A");
    const empty = await create({ name: "Kosong", key: "KSG", description: "   " });
    expect(empty.description).toBeNull();
  });

  it("refuses a description over 500 characters", async () => {
    const response = await call("POST", "/api/v1/projects", {
      name: "Panjang",
      description: "x".repeat(501),
    });
    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(response.body).error.fields?.description).toBeDefined();
  });
});

describe("PATCH /api/v1/projects/:key", () => {
  beforeAll(async () => {
    await create({ name: "Validasi", key: "VAL" });
  });

  it("renames, describes and recolors; the key and status cannot be changed", async () => {
    const before = await create({ name: "Lama", key: "UPD", color: "slate" });
    const response = await call("PATCH", "/api/v1/projects/UPD", {
      name: "  Baru  ",
      description: "Deskripsi",
      color: "teal",
      key: "HACK",
      status: "archived",
      userId: "someone-else",
    });
    expect(response.status).toBe(200);
    const after = projectSchema.parse(response.body);
    expect(after).toMatchObject({
      key: "UPD",
      name: "Baru",
      description: "Deskripsi",
      color: "teal",
      status: "active",
    });
    expect(Date.parse(after.updatedAt)).toBeGreaterThanOrEqual(Date.parse(before.updatedAt));
    const [row] = await db
      .select({ userId: schema.project.userId })
      .from(schema.project)
      .where(eq(schema.project.id, before.id));
    expect(row?.userId).toBe(owner.userId);
  });

  it("clears the description with null and leaves other fields alone", async () => {
    await create({ name: "Hapus deskripsi", key: "CLR", description: "ada", color: "rose" });
    const response = await call("PATCH", "/api/v1/projects/CLR", { description: null });
    expect(projectSchema.parse(response.body)).toMatchObject({
      description: null,
      name: "Hapus deskripsi",
      color: "rose",
    });
  });

  it.each([
    [{}, ""],
    [{ name: "" }, "name"],
    [{ name: "x".repeat(81) }, "name"],
    [{ color: "purple" }, "color"],
  ])("refuses %j with 400 and a field error for %s", async (body, field) => {
    const response = await call("PATCH", "/api/v1/projects/VAL", body);
    expect(response.status).toBe(400);
    const error = apiErrorSchema.parse(response.body).error;
    expect(error.code).toBe("validation_failed");
    if (field !== "") expect(error.fields?.[field]).toBeDefined();
    expect((await get("VAL")).project?.name).toBe("Validasi");
  });

  it("answers 404 for another user's project and changes nothing", async () => {
    await create({ name: "Rahasia", key: "SEC" });
    const response = await strangerCall("PATCH", "/api/v1/projects/SEC", { name: "Diretas" });
    expect(response.status).toBe(404);
    expect((await get("SEC")).project?.name).toBe("Rahasia");
  });
});

describe("archive and restore", () => {
  it("hides an archived project from the active list and refuses changes until restored", async () => {
    await create({ name: "Arsip", key: "ARS" });
    const archived = await call("POST", "/api/v1/projects/ARS/archive");
    expect(archived.status).toBe(200);
    expect(projectSchema.parse(archived.body).status).toBe("archived");

    expect((await list("status=active&limit=50")).items.map((item) => item.key)).not.toContain(
      "ARS",
    );
    expect((await list("status=archived&limit=50")).items.map((item) => item.key)).toContain("ARS");

    // Read-only while archived: the project itself and its board.
    const rename = await call("PATCH", "/api/v1/projects/ARS", { name: "Tidak boleh" });
    expect(rename.status).toBe(409);
    expect(code(rename.body)).toBe("conflict");
    const board = await call("GET", "/api/v1/projects/ARS/board");
    const columnId = (board.body as { columns: { id: string }[] }).columns[0]?.id;
    const card = await call("POST", "/api/v1/projects/ARS/cards", { columnId, title: "Baru" });
    expect(card.status).toBe(409);

    // Archiving twice is harmless.
    expect((await call("POST", "/api/v1/projects/ARS/archive")).status).toBe(200);

    const restored = await call("POST", "/api/v1/projects/ARS/restore");
    expect(projectSchema.parse(restored.body).status).toBe("active");
    expect((await call("PATCH", "/api/v1/projects/ARS", { name: "Boleh lagi" })).status).toBe(200);
  });

  it("answers 404 when another user archives or restores", async () => {
    await create({ name: "Punyaku", key: "MIN" });
    expect((await strangerCall("POST", "/api/v1/projects/MIN/archive")).status).toBe(404);
    expect((await get("MIN")).project?.status).toBe("active");
    await call("POST", "/api/v1/projects/MIN/archive");
    expect((await strangerCall("POST", "/api/v1/projects/MIN/restore")).status).toBe(404);
    expect((await get("MIN")).project?.status).toBe("archived");
  });
});

describe("DELETE /api/v1/projects/:key", () => {
  it("refuses an active project", async () => {
    await create({ name: "Aktif", key: "ACT" });
    const response = await call("DELETE", "/api/v1/projects/ACT");
    expect(response.status).toBe(409);
    expect((await get("ACT")).status).toBe(200);
  });

  it("deletes an archived project with its rows and files, and nothing of other projects", async () => {
    const doomed = await create({ name: "Dihapus", key: "DEL" });
    const kept = await create({ name: "Tetap", key: "KEP" });
    const doomedBoard = await call("GET", "/api/v1/projects/DEL/board");
    const columnId = (doomedBoard.body as { columns: { id: string }[] }).columns[0]?.id;
    await call("POST", "/api/v1/projects/DEL/cards", { columnId, title: "Card" });
    await call("POST", "/api/v1/projects/DEL/commits", {
      summary: "Kerja",
      nextStep: "Lanjut",
    });
    await call("POST", "/api/v1/projects/DEL/documents", { type: "prd", title: "PRD" });
    const doomedPrefix = projectFilePrefix(owner.userId, doomed.id);
    const keptPrefix = projectFilePrefix(owner.userId, kept.id);
    await env.FILES.put(`${doomedPrefix}a.png`, "a");
    await env.FILES.put(`${doomedPrefix}b.png`, "b");
    await env.FILES.put(`${keptPrefix}c.png`, "c");

    await call("POST", "/api/v1/projects/DEL/archive");
    // Another user cannot delete it, even archived.
    expect((await strangerCall("DELETE", "/api/v1/projects/DEL")).status).toBe(404);

    const response = await call("DELETE", "/api/v1/projects/DEL");
    expect(response.status).toBe(204);
    expect((await get("DEL")).status).toBe(404);

    for (const table of [
      schema.boardColumn,
      schema.card,
      schema.label,
      schema.document,
      schema.progressCommit,
    ]) {
      const [row] = await db
        .select({ n: count() })
        .from(table)
        .where(eq(table.projectId, doomed.id));
      expect(row?.n).toBe(0);
    }
    expect((await env.FILES.list({ prefix: doomedPrefix })).objects).toHaveLength(0);
    expect((await env.FILES.list({ prefix: keptPrefix })).objects).toHaveLength(1);
    expect((await get("KEP")).status).toBe(200);

    // The key is free again.
    await create({ name: "Dihapus lagi", key: "DEL" });
  });

  it("answers 404 for a missing project", async () => {
    expect((await call("DELETE", "/api/v1/projects/NOPE")).status).toBe(404);
  });
});

describe("list orders and counts (RIZ-95)", () => {
  it("orders by name, by last change, and pages within the chosen order", async () => {
    const user = await signIn(`${unique("sorter")}@example.com`);
    const as = asUser(request, user.cookie);
    const base = Date.UTC(2026, 10, 1);
    await insertProject(user.userId, { key: "ZED", name: "zebra", updatedAt: new Date(base + 3) });
    await insertProject(user.userId, { key: "ALP", name: "Alpha", updatedAt: new Date(base + 1) });
    await insertProject(user.userId, { key: "MID", name: "mango", updatedAt: new Date(base + 2) });
    // SQLite's lower() folds ASCII only, so "Ä" sorts after "z". A cursor lowercased in
    // JavaScript ("ärger") would sit after "Äzz" and skip it on the next page.
    await insertProject(user.userId, { key: "ARG", name: "Ärger", updatedAt: new Date(base + 4) });
    await insertProject(user.userId, { key: "AZZ", name: "Äzz", updatedAt: new Date(base + 5) });

    const collect = async (sort: string) => {
      const keys: string[] = [];
      let cursor: string | null = null;
      for (let pages = 0; pages < 5; pages += 1) {
        const query = new URLSearchParams({ sort, limit: "2" });
        if (cursor !== null) query.set("cursor", cursor);
        const page = await list(query.toString(), as);
        keys.push(...page.items.map((item) => item.key));
        cursor = page.nextCursor;
        if (cursor === null) break;
      }
      return keys;
    };

    // Case-insensitive for ASCII; every project exactly once across pages of two.
    expect(await collect("name")).toEqual(["ALP", "MID", "ZED", "ARG", "AZZ"]);
    expect(await collect("updated")).toEqual(["AZZ", "ARG", "ZED", "MID", "ALP"]);

    // A cursor from one order is refused in another.
    const first = await list("sort=name&limit=1", as);
    const mismatch = await as(
      "GET",
      `/api/v1/projects?sort=updated&cursor=${first.nextCursor ?? ""}`,
    );
    expect(mismatch.status).toBe(400);
    expect((await as("GET", "/api/v1/projects?sort=popular")).status).toBe(400);
  });

  it("sorts projects without a commit by their last change", async () => {
    const user = await signIn(`${unique("recent")}@example.com`);
    const as = asUser(request, user.cookie);
    const base = Date.UTC(2026, 10, 1);
    await insertProject(user.userId, { key: "OLD", updatedAt: new Date(base) });
    await insertProject(user.userId, { key: "NEW", updatedAt: new Date(base + 1000) });
    await insertProject(user.userId, { key: "CMT", lastCommitAt: new Date(base - 1000) });
    const page = await list("sort=recent", as);
    expect(page.items.map((item) => item.key)).toEqual(["CMT", "NEW", "OLD"]);
  });

  it("counts open cards in the In progress column in the list query", async () => {
    const user = await signIn(`${unique("counter")}@example.com`);
    const as = asUser(request, user.cookie);
    const created = await as("POST", "/api/v1/projects", { name: "Hitung", key: "CNT" });
    const project = projectSchema.parse(created.body);
    const board = await as("GET", "/api/v1/projects/CNT/board");
    const columns = (board.body as { columns: { id: string; name: string }[] }).columns;
    const inProgress = columns.find((column) => column.name === "In progress");
    const todo = columns.find((column) => column.name === "To do");
    if (!inProgress || !todo) throw new Error("default columns missing");
    await insertCard(project.id, { number: 1, columnId: inProgress.id });
    await insertCard(project.id, { number: 2, columnId: inProgress.id });
    await insertCard(project.id, { number: 3, columnId: inProgress.id, archivedAt: new Date() });
    await insertCard(project.id, { number: 4, columnId: todo.id });

    const page = await list("", as);
    expect(page.items.find((item) => item.key === "CNT")?.inProgressCount).toBe(2);
  });
});

describe("hints (RIZ-98)", () => {
  it("remembers a closed hint per user, once, and refuses unknown hints", async () => {
    const user = await signIn(`${unique("hinted")}@example.com`);
    const other = await signIn(`${unique("unhinted")}@example.com`);
    const as = asUser(request, user.cookie);
    const accountOf = async (who: ReturnType<typeof asUser>) =>
      (await who("GET", "/api/v1/account")).body as { dismissedHints: string[] };

    expect((await accountOf(as)).dismissedHints).toEqual([]);
    expect((await as("PUT", "/api/v1/account/hints/commit-progress")).status).toBe(204);
    expect((await as("PUT", "/api/v1/account/hints/commit-progress")).status).toBe(204);
    expect((await accountOf(as)).dismissedHints).toEqual(["commit-progress"]);
    expect((await accountOf(asUser(request, other.cookie))).dismissedHints).toEqual([]);
    expect((await as("PUT", "/api/v1/account/hints/anything")).status).toBe(400);

    const unauthenticated = await request("/api/v1/account/hints/commit-progress", {
      method: "PUT",
    });
    expect(unauthenticated.status).toBe(401);
  });
});
