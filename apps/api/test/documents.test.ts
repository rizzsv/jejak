import * as schema from "@vaaleant/db";
import {
  apiErrorSchema,
  boardSchema,
  cardDetailSchema,
  documentDetailSchema,
  documentListSchema,
  documentVersionListSchema,
  documentVersionSchema,
} from "@vaaleant/shared";
import { count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { updateDocument } from "../src/data/documents";
import { asUser, createTestApp, db, unique } from "./helpers";

const { request, signIn } = createTestApp();

let call: ReturnType<typeof asUser>;
let strangerCall: ReturnType<typeof asUser>;
let ownerId: string;

beforeAll(async () => {
  const owner = await signIn(`${unique("writer")}@example.com`);
  const stranger = await signIn(`${unique("stranger")}@example.com`);
  ownerId = owner.userId;
  call = asUser(request, owner.cookie);
  strangerCall = asUser(request, stranger.cookie);
  await strangerCall("POST", "/api/v1/projects", { name: "Lain", key: "LAN" });
});

async function newProject(key: string) {
  expect((await call("POST", "/api/v1/projects", { name: key, key })).status).toBe(201);
}

async function newDocument(key: string, type: "prd" | "erd" | "doc", title: string) {
  const created = await call("POST", `/api/v1/projects/${key}/documents`, { type, title });
  expect(created.status).toBe(201);
  return documentDetailSchema.parse(created.body);
}

async function save(key: string, id: string, base: string, content: string) {
  return call("PATCH", `/api/v1/projects/${key}/documents/${id}`, { content, baseUpdatedAt: base });
}

describe("documents (RIZ-110)", () => {
  it("creates, lists per type, edits, renames and deletes", async () => {
    await newProject("DOC");
    const prd = await newDocument("DOC", "prd", "PRD Jejak");
    await newDocument("DOC", "erd", "Skema");
    const list = documentListSchema.parse(
      (await call("GET", "/api/v1/projects/DOC/documents?type=prd")).body,
    );
    expect(list.items.map((item) => item.title)).toEqual(["PRD Jejak"]);

    const saved = await save("DOC", prd.id, prd.updatedAt, "# Tujuan\n\nKembali ke konteks.");
    expect(saved.status).toBe(200);
    const after = documentDetailSchema.parse(saved.body);
    expect(after.content).toBe("# Tujuan\n\nKembali ke konteks.");

    const renamed = await call("PATCH", `/api/v1/projects/DOC/documents/${prd.id}`, {
      title: "PRD v2",
      baseUpdatedAt: after.updatedAt,
    });
    expect(documentDetailSchema.parse(renamed.body).title).toBe("PRD v2");

    expect((await call("DELETE", `/api/v1/projects/DOC/documents/${prd.id}`)).status).toBe(204);
    expect((await call("GET", `/api/v1/projects/DOC/documents/${prd.id}`)).status).toBe(404);
  });

  it("answers conflict to a save from a stale tab and changes nothing", async () => {
    await newProject("CFL");
    const created = await newDocument("CFL", "doc", "Catatan");
    const tabA = await save("CFL", created.id, created.updatedAt, "dari tab A");
    expect(tabA.status).toBe(200);
    const tabB = await save("CFL", created.id, created.updatedAt, "dari tab B");
    expect(tabB.status).toBe(409);
    expect(apiErrorSchema.parse(tabB.body).error.code).toBe("conflict");
    const current = documentDetailSchema.parse(
      (await call("GET", `/api/v1/projects/CFL/documents/${created.id}`)).body,
    );
    expect(current.content).toBe("dari tab A");
  });

  it("rejects content over 500 KB", async () => {
    await newProject("BIG");
    const created = await newDocument("BIG", "doc", "Besar");
    const response = await save("BIG", created.id, created.updatedAt, "a".repeat(500_001));
    expect(response.status).toBe(400);
  });
});

describe("document versions (RIZ-111)", () => {
  it("keeps at most one automatic version per 10 minutes: one hour of autosave gives 6", async () => {
    await newProject("VER");
    const created = await newDocument("VER", "doc", "Autosave");
    const projectRow = await db.query.project.findFirst({
      where: eq(schema.project.key, "VER"),
    });
    if (!projectRow) throw new Error("no project");
    let base = created.updatedAt;
    const start = Date.now();
    for (let minute = 0; minute < 60; minute += 1) {
      const result = await updateDocument(
        db,
        projectRow.id,
        created.id,
        ownerId,
        { content: `isi menit ${String(minute)}`, baseUpdatedAt: base },
        start + minute * 60_000,
      );
      if (result.kind !== "ok") throw new Error(result.kind);
      base = result.value.updatedAt;
    }
    const [row] = await db
      .select({ total: count() })
      .from(schema.documentVersion)
      .where(eq(schema.documentVersion.documentId, created.id));
    expect(row?.total).toBe(6);
  });

  it("restores a version without losing the latest text", async () => {
    await newProject("RST");
    const created = await newDocument("RST", "doc", "Pulihkan");
    const first = documentDetailSchema.parse(
      (await save("RST", created.id, created.updatedAt, "versi satu")).body,
    );
    // "Simpan versi" snapshots "versi satu" now.
    expect(
      (await call("POST", `/api/v1/projects/RST/documents/${created.id}/versions`)).status,
    ).toBe(201);
    await save("RST", created.id, first.updatedAt, "versi dua, yang terakhir");

    const versions = documentVersionListSchema.parse(
      (await call("GET", `/api/v1/projects/RST/documents/${created.id}/versions`)).body,
    ).items;
    const versionOne = await Promise.all(
      versions.map(async (item) =>
        documentVersionSchema.parse(
          (await call("GET", `/api/v1/projects/RST/documents/${created.id}/versions/${item.id}`))
            .body,
        ),
      ),
    ).then((items) => items.find((item) => item.content === "versi satu"));
    if (!versionOne) throw new Error("version not found");

    const restored = await call(
      "POST",
      `/api/v1/projects/RST/documents/${created.id}/versions/${versionOne.id}/restore`,
    );
    expect(documentDetailSchema.parse(restored.body).content).toBe("versi satu");

    const afterRestore = documentVersionListSchema.parse(
      (await call("GET", `/api/v1/projects/RST/documents/${created.id}/versions`)).body,
    ).items;
    const contents = await Promise.all(
      afterRestore.map(
        async (item) =>
          documentVersionSchema.parse(
            (await call("GET", `/api/v1/projects/RST/documents/${created.id}/versions/${item.id}`))
              .body,
          ).content,
      ),
    );
    expect(contents).toContain("versi dua, yang terakhir");
    expect(afterRestore[0]?.authorName).not.toBeNull();
  });
});

describe("card and document links (RIZ-119)", () => {
  it("shows the link on both sides, refuses other projects, and survives document deletion", async () => {
    await newProject("LNK");
    const prd = await newDocument("LNK", "prd", "PRD");
    const state = boardSchema.parse((await call("GET", "/api/v1/projects/LNK/board")).body);
    const [col] = state.columns;
    if (!col) throw new Error("no column");
    const item = cardDetailSchema.parse(
      (await call("POST", "/api/v1/projects/LNK/cards", { columnId: col.id, title: "Login" })).body,
    );
    const linked = await call("PATCH", `/api/v1/projects/LNK/cards/${String(item.number)}`, {
      documentIds: [prd.id],
    });
    expect(cardDetailSchema.parse(linked.body).documents.map((doc) => doc.id)).toEqual([prd.id]);
    const doc = documentDetailSchema.parse(
      (await call("GET", `/api/v1/projects/LNK/documents/${prd.id}`)).body,
    );
    expect(doc.cards).toEqual([
      { id: item.id, number: item.number, title: "Login", columnName: "Backlog" },
    ]);
    expect(
      boardSchema.parse((await call("GET", "/api/v1/projects/LNK/board")).body).cards[0]
        ?.documentCount,
    ).toBe(1);

    const strangerDocs = await strangerCall("POST", "/api/v1/projects/LAN/documents", {
      type: "doc",
      title: "Milik orang",
    });
    const foreign = documentDetailSchema.parse(strangerDocs.body);
    const refused = await call("PATCH", `/api/v1/projects/LNK/cards/${String(item.number)}`, {
      documentIds: [foreign.id],
    });
    expect(refused.status).toBe(400);

    expect((await call("DELETE", `/api/v1/projects/LNK/documents/${prd.id}`)).status).toBe(204);
    const card = cardDetailSchema.parse(
      (await call("GET", `/api/v1/projects/LNK/cards/${String(item.number)}`)).body,
    );
    expect(card.documents).toEqual([]);
  });

  it("keeps documents and versions private to their owner", async () => {
    await newProject("PRI");
    const secret = await newDocument("PRI", "doc", "Rahasia");
    expect((await strangerCall("GET", "/api/v1/projects/PRI/documents")).status).toBe(404);
    expect((await strangerCall("GET", `/api/v1/projects/LAN/documents/${secret.id}`)).status).toBe(
      404,
    );
    expect(
      (
        await strangerCall("PATCH", `/api/v1/projects/LAN/documents/${secret.id}`, {
          content: "x",
          baseUpdatedAt: secret.updatedAt,
        })
      ).status,
    ).toBe(404);
    expect(
      (await strangerCall("GET", `/api/v1/projects/LAN/documents/${secret.id}/versions`)).status,
    ).toBe(404);
    expect(
      (await strangerCall("DELETE", `/api/v1/projects/LAN/documents/${secret.id}`)).status,
    ).toBe(404);
  });
});
