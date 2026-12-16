import * as schema from "@vaaleant/db";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, insertProject, unique } from "./helpers";

let userId: string;

beforeAll(async () => {
  const [row] = await db
    .insert(schema.user)
    .values({
      id: schema.createId(),
      name: "Schema test",
      email: `${unique("schema")}@example.com`,
    })
    .returning();
  if (row === undefined) throw new Error("user insert failed");
  userId = row.id;
});

/** Builds one project with a row in every child table and returns the ids. */
async function buildProjectGraph(key: string) {
  const project = await insertProject(userId, { key });
  const [column] = await db
    .insert(schema.boardColumn)
    .values({ projectId: project.id, name: "To do", position: "a0" })
    .returning();
  if (column === undefined) throw new Error("column insert failed");
  const [card] = await db
    .insert(schema.card)
    .values({
      projectId: project.id,
      columnId: column.id,
      number: 1,
      title: "Card",
      position: "a0",
    })
    .returning();
  if (card === undefined) throw new Error("card insert failed");
  const [label] = await db
    .insert(schema.label)
    .values({ projectId: project.id, name: "backend" })
    .returning();
  if (label === undefined) throw new Error("label insert failed");
  await db.insert(schema.cardLabel).values({ cardId: card.id, labelId: label.id });
  await db.insert(schema.checklistItem).values({ cardId: card.id, text: "Step", position: "a0" });
  const [doc] = await db
    .insert(schema.document)
    .values({ projectId: project.id, type: "prd", title: "PRD", content: "# PRD" })
    .returning();
  if (doc === undefined) throw new Error("document insert failed");
  await db
    .insert(schema.documentVersion)
    .values({ documentId: doc.id, authorId: userId, format: "markdown", content: "# old" });
  await db.insert(schema.cardDocument).values({ cardId: card.id, documentId: doc.id });
  const [commit] = await db
    .insert(schema.progressCommit)
    .values({
      projectId: project.id,
      cardId: card.id,
      done: "Selesai",
      lastPosition: "Di sini",
      nextStep: "Lanjut",
    })
    .returning();
  if (commit === undefined) throw new Error("commit insert failed");
  return { project, column, card, label, doc, commit };
}

async function count(table: string, column: string, value: string): Promise<number> {
  const row = await env.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${column} = ?`)
    .bind(value)
    .first<{ n: number }>();
  return row?.n ?? -1;
}

describe("database constraints", () => {
  it("has foreign keys enforced", async () => {
    const row = await env.DB.prepare("PRAGMA foreign_keys").first<{ foreign_keys: number }>();
    expect(row?.foreign_keys).toBe(1);
  });

  it("deleting a project deletes every row under it", async () => {
    const graph = await buildProjectGraph("DEL");
    await db.delete(schema.project).where(eq(schema.project.id, graph.project.id));

    expect(await count("board_column", "project_id", graph.project.id)).toBe(0);
    expect(await count("card", "project_id", graph.project.id)).toBe(0);
    expect(await count("label", "project_id", graph.project.id)).toBe(0);
    expect(await count("card_label", "card_id", graph.card.id)).toBe(0);
    expect(await count("checklist_item", "card_id", graph.card.id)).toBe(0);
    expect(await count("document", "project_id", graph.project.id)).toBe(0);
    expect(await count("document_version", "document_id", graph.doc.id)).toBe(0);
    expect(await count("card_document", "card_id", graph.card.id)).toBe(0);
    expect(await count("progress_commit", "project_id", graph.project.id)).toBe(0);
  });

  it("deleting a card keeps the progress commits that link to it", async () => {
    const graph = await buildProjectGraph("KEP");
    await db.delete(schema.card).where(eq(schema.card.id, graph.card.id));
    const commit = await db.query.progressCommit.findFirst({
      where: eq(schema.progressCommit.id, graph.commit.id),
    });
    expect(commit).toMatchObject({ id: graph.commit.id, cardId: null });
  });

  it("deleting a column keeps its cards with no column", async () => {
    const graph = await buildProjectGraph("COL");
    await db.delete(schema.boardColumn).where(eq(schema.boardColumn.id, graph.column.id));
    const card = await db.query.card.findFirst({ where: eq(schema.card.id, graph.card.id) });
    expect(card?.columnId).toBeNull();
  });

  it.each([
    [
      "duplicate project key per user",
      "INSERT INTO project (id, user_id, key, name, created_at, updated_at) VALUES (?, ?, 'DUP', 'x', 0, 0)",
      true,
    ],
    [
      "lowercase project key",
      "INSERT INTO project (id, user_id, key, name, created_at, updated_at) VALUES (?, ?, 'ab', 'x', 0, 0)",
      false,
    ],
    [
      "project key with symbols",
      "INSERT INTO project (id, user_id, key, name, created_at, updated_at) VALUES (?, ?, 'AB-', 'x', 0, 0)",
      false,
    ],
  ])("rejects %s", async (_name, sql, needsExisting) => {
    if (needsExisting) await insertProject(userId, { key: "DUP" });
    await expect(env.DB.prepare(sql).bind(schema.createId(), userId).run()).rejects.toThrow();
  });

  it("rejects a duplicate card number in one project", async () => {
    const graph = await buildProjectGraph("NUM");
    await expect(
      db
        .insert(schema.card)
        .values({ projectId: graph.project.id, number: 1, title: "Dup", position: "a1" }),
    ).rejects.toThrow();
  });
});

describe("query plans use indexes (RIZ-83)", () => {
  async function plan(sql: string): Promise<string> {
    const { results } = await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{ detail: string }>();
    return results.map((row) => row.detail).join(" | ");
  }

  it.each([
    [
      "projects per user ordered by last commit",
      "SELECT * FROM project WHERE user_id = 'u' AND status = 'active' ORDER BY last_commit_at DESC, id DESC LIMIT 21",
      "project_user_status_last_commit_idx",
    ],
    [
      "cards per project and column by position",
      "SELECT * FROM card WHERE project_id = 'p' AND column_id = 'c' ORDER BY position",
      "card_project_column_position_idx",
    ],
    [
      "commits per project, newest first",
      "SELECT * FROM progress_commit WHERE project_id = 'p' ORDER BY created_at DESC LIMIT 20",
      "progress_commit_project_created_idx",
    ],
    [
      "documents per project and type",
      "SELECT * FROM document WHERE project_id = 'p' AND type = 'prd'",
      "document_project_type_idx",
    ],
  ])("%s", async (_name, sql, index) => {
    const detail = await plan(sql);
    expect(detail).toContain(index);
    expect(detail).not.toContain("USE TEMP B-TREE");
  });
});
