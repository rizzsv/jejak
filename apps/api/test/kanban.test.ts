import { boardColumn, card, cardActivity, checklistItem as checklistItemTable } from "@vaaleant/db";
import {
  apiErrorSchema,
  boardColumnSchema,
  boardSchema,
  cardDetailSchema,
  cardRefResultSchema,
  COLUMN_LIMIT,
  labelSchema,
} from "@vaaleant/shared";
import type { Board } from "@vaaleant/shared";
import { asc, eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestApp, db, insertCard, unique } from "./helpers";

/*
 * Phase 5 (Kanban board): column management (RIZ-99), card IDs (RIZ-100, RIZ-108), labels PUT
 * (RIZ-101) and card activity (RIZ-109). Each describe signs in its own user so the 120 writes per
 * minute limit (DECISIONS #75) never decides a result.
 */

const { request, signIn } = createTestApp();

async function newUser(prefix: string) {
  const session = await signIn(`${unique(prefix)}@example.com`);
  return asUser(request, session.cookie);
}

type Call = Awaited<ReturnType<typeof newUser>>;

async function newProject(call: Call, key: string) {
  const created = await call("POST", "/api/v1/projects", { name: `Project ${key}`, key });
  expect(created.status).toBe(201);
}

async function board(call: Call, key: string): Promise<Board> {
  const response = await call("GET", `/api/v1/projects/${key}/board`);
  expect(response.status).toBe(200);
  return boardSchema.parse(response.body);
}

async function addCard(call: Call, key: string, columnId: string, title: string) {
  const response = await call("POST", `/api/v1/projects/${key}/cards`, { columnId, title });
  expect(response.status).toBe(201);
  return cardDetailSchema.parse(response.body);
}

async function columnsOf(call: Call, key: string) {
  const { columns } = await board(call, key);
  return columns;
}

function column(columns: Board["columns"], name: string) {
  const found = columns.find((item) => item.name === name);
  if (!found) throw new Error(`no column ${name}`);
  return found;
}

/** The project id behind a board, read through one of its columns. */
async function projectIdOf(columns: Board["columns"]) {
  const row = await db.query.boardColumn.findFirst({
    where: eq(boardColumn.id, columns[0]?.id ?? ""),
  });
  if (!row) throw new Error("no column row");
  return row.projectId;
}

function errorField(body: unknown, field: string) {
  return apiErrorSchema.parse(body).error.fields?.[field];
}

describe("columns (RIZ-99)", () => {
  let call: Call;
  let stranger: Call;

  beforeAll(async () => {
    call = await newUser("columns");
    stranger = await newUser("columns-stranger");
    await newProject(stranger, "OTH");
  });

  it("adds a column at the right end, refuses a duplicate name and renames", async () => {
    await newProject(call, "COLA");
    const created = await call("POST", "/api/v1/projects/COLA/columns", { name: "  Testing  " });
    expect(created.status).toBe(201);
    const testing = boardColumnSchema.parse(created.body);
    expect(testing.name).toBe("Testing");
    expect((await columnsOf(call, "COLA")).map((item) => item.name)).toEqual([
      "Backlog",
      "To do",
      "In progress",
      "Review",
      "Done",
      "Testing",
    ]);

    const duplicate = await call("POST", "/api/v1/projects/COLA/columns", { name: "done" });
    expect(duplicate.status).toBe(409);
    expect(errorField(duplicate.body, "name")).toBeDefined();
    const empty = await call("POST", "/api/v1/projects/COLA/columns", { name: "   " });
    expect(empty.status).toBe(400);

    const renamed = await call("PATCH", `/api/v1/projects/COLA/columns/${testing.id}`, {
      name: "QA",
    });
    expect(renamed.status).toBe(200);
    expect((await columnsOf(call, "COLA")).at(-1)).toEqual({ id: testing.id, name: "QA" });
    // Renaming to its own name in another case is fine; to a sibling's name is not.
    expect(
      (await call("PATCH", `/api/v1/projects/COLA/columns/${testing.id}`, { name: "qa" })).status,
    ).toBe(200);
    expect(
      (await call("PATCH", `/api/v1/projects/COLA/columns/${testing.id}`, { name: "Review" }))
        .status,
    ).toBe(409);
  });

  it("reorders with one row written and keeps the order after reload", async () => {
    await newProject(call, "COLB");
    const columns = await columnsOf(call, "COLB");
    const done = column(columns, "Done");
    const backlog = column(columns, "Backlog");
    const todo = column(columns, "To do");
    const projectId = await projectIdOf(columns);
    const projectColumns = () =>
      db
        .select({ id: boardColumn.id, position: boardColumn.position })
        .from(boardColumn)
        .where(eq(boardColumn.projectId, projectId))
        .orderBy(asc(boardColumn.id));
    const before = await projectColumns();

    // Done between Backlog and To do.
    const moved = await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {
      afterId: backlog.id,
      beforeId: todo.id,
    });
    expect(moved.status).toBe(200);
    const after = await projectColumns();
    const changed = after.filter(
      (row) => before.find((old) => old.id === row.id)?.position !== row.position,
    );
    expect(changed.map((row) => row.id)).toEqual([done.id]);
    expect((await columnsOf(call, "COLB")).map((item) => item.name)).toEqual([
      "Backlog",
      "Done",
      "To do",
      "In progress",
      "Review",
    ]);

    // To the left edge, then the right edge.
    await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {
      afterId: null,
      beforeId: backlog.id,
    });
    expect((await columnsOf(call, "COLB"))[0]?.name).toBe("Done");
    const review = column(columns, "Review");
    await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {
      afterId: review.id,
      beforeId: null,
    });
    expect((await columnsOf(call, "COLB")).at(-1)?.name).toBe("Done");

    // Invalid reorders.
    const self = await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {
      afterId: done.id,
      beforeId: null,
    });
    expect(self.status).toBe(400);
    const half = await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {
      afterId: backlog.id,
    });
    expect(half.status).toBe(400);
    const nothing = await call("PATCH", `/api/v1/projects/COLB/columns/${done.id}`, {});
    expect(nothing.status).toBe(400);
  });

  it("deletes an empty column, refuses one with cards until they have a destination", async () => {
    await newProject(call, "COLC");
    const columns = await columnsOf(call, "COLC");
    const backlog = column(columns, "Backlog");
    const todo = column(columns, "To do");
    const review = column(columns, "Review");
    const keep = await addCard(call, "COLC", todo.id, "Sudah di To do");
    const first = await addCard(call, "COLC", backlog.id, "Pertama");
    const second = await addCard(call, "COLC", backlog.id, "Kedua");
    const archived = await addCard(call, "COLC", backlog.id, "Diarsipkan");
    await call("POST", `/api/v1/projects/COLC/cards/${String(archived.number)}/archive`);

    const empty = await call("DELETE", `/api/v1/projects/COLC/columns/${review.id}`);
    expect(empty.status).toBe(200);
    expect((await columnsOf(call, "COLC")).map((item) => item.id)).not.toContain(review.id);

    const refused = await call("DELETE", `/api/v1/projects/COLC/columns/${backlog.id}`);
    expect(refused.status).toBe(409);
    expect(apiErrorSchema.parse(refused.body).error.code).toBe("conflict");
    expect(errorField(refused.body, "moveCardsTo")).toBeDefined();
    const toItself = await call(
      "DELETE",
      `/api/v1/projects/COLC/columns/${backlog.id}?moveCardsTo=${backlog.id}`,
    );
    expect(toItself.status).toBe(400);
    const toMissing = await call(
      "DELETE",
      `/api/v1/projects/COLC/columns/${backlog.id}?moveCardsTo=${review.id}`,
    );
    expect(toMissing.status).toBe(400);
    expect((await columnsOf(call, "COLC")).map((item) => item.id)).toContain(backlog.id);

    const deleted = await call(
      "DELETE",
      `/api/v1/projects/COLC/columns/${backlog.id}?moveCardsTo=${todo.id}`,
    );
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ movedCards: 3 });
    const state = await board(call, "COLC");
    expect(state.columns.map((item) => item.name)).toEqual(["To do", "In progress", "Done"]);
    // The moved cards keep their order, below the cards already there.
    expect(
      state.cards.filter((item) => item.columnId === todo.id).map((item) => item.title),
    ).toEqual(["Sudah di To do", "Pertama", "Kedua"]);
    expect(state.cards.find((item) => item.id === keep.id)?.columnId).toBe(todo.id);
    // No card is left without a column, archived ones included.
    const orphans = await db
      .select({ id: card.id })
      .from(card)
      .where(eq(card.columnId, backlog.id));
    expect(orphans).toEqual([]);
    const archivedRow = await db.query.card.findFirst({ where: eq(card.id, archived.id) });
    expect(archivedRow?.columnId).toBe(todo.id);

    // The move is history on each live card.
    const detail = cardDetailSchema.parse(
      (await call("GET", `/api/v1/projects/COLC/cards/${String(first.number)}`)).body,
    );
    expect(detail.activity[0]).toMatchObject({ type: "moved", from: "Backlog", to: "To do" });
    const secondDetail = cardDetailSchema.parse(
      (await call("GET", `/api/v1/projects/COLC/cards/${String(second.number)}`)).body,
    );
    expect(secondDetail.activity[0]).toMatchObject({ type: "moved", from: "Backlog", to: "To do" });
  });

  it("deletes a column of 150 cards in one go, keeping their order", async () => {
    // D1 allows 100 bound parameters per statement: the delete must not grow a statement per card.
    await newProject(call, "COLV");
    const columns = await columnsOf(call, "COLV");
    const backlog = column(columns, "Backlog");
    const done = column(columns, "Done");
    const projectId = await projectIdOf(columns);
    const keys = generateNKeysBetween(null, null, 150);
    for (const [index, position] of keys.entries()) {
      await insertCard(projectId, {
        number: index + 1,
        columnId: backlog.id,
        position,
        ...(index % 10 === 9 ? { archivedAt: new Date() } : {}),
      });
    }
    // A card the delete releases without having read it (one added to the column meanwhile) is
    // never left without a column: it goes to the end of the destination too.
    await insertCard(projectId, { number: 151, columnId: null, position: "a0" });
    const deleted = await call(
      "DELETE",
      `/api/v1/projects/COLV/columns/${backlog.id}?moveCardsTo=${done.id}`,
    );
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ movedCards: 150 });
    const rows = await db
      .select({ number: card.number })
      .from(card)
      .where(eq(card.columnId, done.id))
      .orderBy(asc(card.position), asc(card.id));
    expect(rows.map((row) => row.number)).toEqual([...keys.map((_, index) => index + 1), 151]);
    const history = await db
      .select({ id: cardActivity.id })
      .from(cardActivity)
      .innerJoin(card, eq(card.id, cardActivity.cardId))
      .where(eq(card.projectId, projectId));
    expect(history).toHaveLength(135);
  });

  it("never deletes the last column, even with two deletes at once", async () => {
    await newProject(call, "COLD");
    const columns = await columnsOf(call, "COLD");
    for (const item of columns.slice(2)) {
      expect((await call("DELETE", `/api/v1/projects/COLD/columns/${item.id}`)).status).toBe(200);
    }
    const [one, two] = columns;
    if (!one || !two) throw new Error("no columns");
    const results = await Promise.all([
      call("DELETE", `/api/v1/projects/COLD/columns/${one.id}`),
      call("DELETE", `/api/v1/projects/COLD/columns/${two.id}`),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(await columnsOf(call, "COLD")).toHaveLength(1);

    const [last] = await columnsOf(call, "COLD");
    if (!last) throw new Error("no column");
    const refused = await call("DELETE", `/api/v1/projects/COLD/columns/${last.id}`);
    expect(refused.status).toBe(409);
    expect(errorField(refused.body, "id")).toBeDefined();
  });

  it(`stops at ${String(COLUMN_LIMIT)} columns`, async () => {
    await newProject(call, "COLE");
    const existing = (await columnsOf(call, "COLE")).length;
    for (let index = existing; index < COLUMN_LIMIT; index += 1) {
      const response = await call("POST", "/api/v1/projects/COLE/columns", {
        name: `Kolom ${String(index)}`,
      });
      expect(response.status).toBe(201);
    }
    const over = await call("POST", "/api/v1/projects/COLE/columns", { name: "Satu lagi" });
    expect(over.status).toBe(409);
  });

  it("never lets another user read or change columns, and blocks an archived project", async () => {
    await newProject(call, "COLF");
    const columns = await columnsOf(call, "COLF");
    const target = column(columns, "Review");
    const other = column(columns, "Done");

    expect((await stranger("POST", "/api/v1/projects/COLF/columns", { name: "x" })).status).toBe(
      404,
    );
    expect(
      (await stranger("PATCH", `/api/v1/projects/COLF/columns/${target.id}`, { name: "x" })).status,
    ).toBe(404);
    expect((await stranger("DELETE", `/api/v1/projects/COLF/columns/${target.id}`)).status).toBe(
      404,
    );
    // The owner's column ids through the stranger's own project.
    expect(
      (await stranger("PATCH", `/api/v1/projects/OTH/columns/${target.id}`, { name: "x" })).status,
    ).toBe(404);
    expect((await stranger("DELETE", `/api/v1/projects/OTH/columns/${target.id}`)).status).toBe(
      404,
    );
    const strangerColumns = await columnsOf(stranger, "OTH");
    const strangerColumn = column(strangerColumns, "Review");
    const intoForeign = await stranger(
      "DELETE",
      `/api/v1/projects/OTH/columns/${strangerColumn.id}?moveCardsTo=${other.id}`,
    );
    expect(intoForeign.status).toBe(400);
    const besideForeign = await stranger(
      "PATCH",
      `/api/v1/projects/OTH/columns/${strangerColumn.id}`,
      { afterId: other.id, beforeId: null },
    );
    expect(besideForeign.status).toBe(400);
    expect(await columnsOf(call, "COLF")).toEqual(columns);

    expect((await call("POST", "/api/v1/projects/COLF/archive")).status).toBe(200);
    expect((await call("POST", "/api/v1/projects/COLF/columns", { name: "x" })).status).toBe(409);
    expect(
      (await call("PATCH", `/api/v1/projects/COLF/columns/${target.id}`, { name: "x" })).status,
    ).toBe(409);
    expect((await call("DELETE", `/api/v1/projects/COLF/columns/${target.id}`)).status).toBe(409);
  });
});

describe("cards: one write per reorder, IDs and labels (RIZ-100, RIZ-101, RIZ-108)", () => {
  let call: Call;
  let stranger: Call;

  beforeAll(async () => {
    call = await newUser("cards");
    stranger = await newUser("cards-stranger");
    await newProject(call, "CRD");
  });

  it("reorders inside a column by writing only the moved card", async () => {
    const columns = await columnsOf(call, "CRD");
    const projectId = await projectIdOf(columns);
    const backlog = column(columns, "Backlog");
    const a = await addCard(call, "CRD", backlog.id, "A");
    const b = await addCard(call, "CRD", backlog.id, "B");
    const c = await addCard(call, "CRD", backlog.id, "C");
    const snapshot = () =>
      db
        .select({ id: card.id, position: card.position, updatedAt: card.updatedAt })
        .from(card)
        .where(eq(card.projectId, projectId))
        .orderBy(asc(card.id));
    const activityRows = () => db.select({ id: cardActivity.id }).from(cardActivity);
    const before = await snapshot();
    const activityBefore = (await activityRows()).length;

    const moved = await call("POST", `/api/v1/projects/CRD/cards/${String(c.number)}/move`, {
      columnId: backlog.id,
      afterId: null,
      beforeId: a.id,
    });
    expect(moved.status).toBe(200);
    const after = await snapshot();
    const changed = after.filter((row) => {
      const old = before.find((item) => item.id === row.id);
      return old?.position !== row.position || old.updatedAt.getTime() !== row.updatedAt.getTime();
    });
    expect(changed.map((row) => row.id)).toEqual([c.id]);
    // A reorder inside the column is not history.
    expect((await activityRows()).length).toBe(activityBefore);
    expect(
      (await board(call, "CRD")).cards
        .filter((item) => item.columnId === backlog.id)
        .map((item) => item.title),
    ).toEqual(["C", "A", "B"]);
    expect(b.number).toBeGreaterThan(a.number);
  });

  it("finds a card by its ID only among the user's own live cards", async () => {
    const [backlog] = await columnsOf(call, "CRD");
    if (!backlog) throw new Error("no column");
    const item = await addCard(call, "CRD", backlog.id, "Cari aku");
    const found = await call("GET", `/api/v1/cards/by-number/CRD-${String(item.number)}`);
    expect(found.status).toBe(200);
    expect(cardRefResultSchema.parse(found.body)).toEqual({
      projectKey: "CRD",
      projectName: "Project CRD",
      number: item.number,
      title: "Cari aku",
    });
    // Typed in lower case it is the same ID.
    expect((await call("GET", `/api/v1/cards/by-number/crd-${String(item.number)}`)).status).toBe(
      200,
    );
    for (const ref of ["CRD-0", "CRD-99999", "CRD", "C-1", "CRD-1-2", "XYZ-1"]) {
      expect((await call("GET", `/api/v1/cards/by-number/${ref}`)).status).toBe(404);
    }
    // Another user gets the same 404 as for a card that does not exist.
    const foreign = await stranger("GET", `/api/v1/cards/by-number/CRD-${String(item.number)}`);
    expect(foreign.status).toBe(404);
    // An archived card is not found either.
    await call("POST", `/api/v1/projects/CRD/cards/${String(item.number)}/archive`);
    expect((await call("GET", `/api/v1/cards/by-number/CRD-${String(item.number)}`)).status).toBe(
      404,
    );
    // Signed out: 401.
    expect((await request(`/api/v1/cards/by-number/CRD-1`)).status).toBe(401);
  });

  it("replaces a card's labels with PUT and refuses a label of another project", async () => {
    const [backlog] = await columnsOf(call, "CRD");
    if (!backlog) throw new Error("no column");
    const item = await addCard(call, "CRD", backlog.id, "Berlabel");
    const one = labelSchema.parse(
      (await call("POST", "/api/v1/projects/CRD/labels", { name: "ui", color: "sky" })).body,
    );
    const two = labelSchema.parse(
      (await call("POST", "/api/v1/projects/CRD/labels", { name: "api", color: "teal" })).body,
    );
    const path = `/api/v1/projects/CRD/cards/${String(item.number)}/labels`;
    const set = await call("PUT", path, { labelIds: [one.id, two.id] });
    expect(set.status).toBe(200);
    expect(cardDetailSchema.parse(set.body).labelIds.sort()).toEqual([one.id, two.id].sort());
    const replaced = await call("PUT", path, { labelIds: [two.id] });
    expect(cardDetailSchema.parse(replaced.body).labelIds).toEqual([two.id]);

    await newProject(stranger, "STR");
    const foreign = labelSchema.parse(
      (await stranger("POST", "/api/v1/projects/STR/labels", { name: "x", color: "rose" })).body,
    );
    expect((await call("PUT", path, { labelIds: [foreign.id] })).status).toBe(400);
    // The stranger cannot touch the owner's card.
    expect((await stranger("PUT", path, { labelIds: [] })).status).toBe(404);
  });

  it("reorders a checklist by writing only the moved item", async () => {
    const [backlog] = await columnsOf(call, "CRD");
    if (!backlog) throw new Error("no column");
    const item = await addCard(call, "CRD", backlog.id, "Berchecklist");
    const base = `/api/v1/projects/CRD/cards/${String(item.number)}/checklist`;
    const ids: string[] = [];
    for (const text of ["Satu", "Dua", "Tiga"]) {
      const created = await call("POST", base, { text });
      expect(created.status).toBe(201);
      ids.push((created.body as { id: string }).id);
    }
    const [one, two, three] = ids;
    if (!one || !two || !three) throw new Error("no items");
    const texts = async () =>
      cardDetailSchema
        .parse((await call("GET", `/api/v1/projects/CRD/cards/${String(item.number)}`)).body)
        .checklistItems.map((entry) => entry.text);
    const positions = async () =>
      new Map(
        (
          await db
            .select({ id: checklistItemTable.id, position: checklistItemTable.position })
            .from(checklistItemTable)
            .where(eq(checklistItemTable.cardId, item.id))
        ).map((row) => [row.id, row.position]),
      );

    const before = await positions();
    // "Tiga" to the top.
    const moved = await call("PATCH", `${base}/${three}`, { afterId: null, beforeId: one });
    expect(moved.status).toBe(200);
    expect(await texts()).toEqual(["Tiga", "Satu", "Dua"]);
    const after = await positions();
    expect([one, two, three].filter((id) => before.get(id) !== after.get(id))).toEqual([three]);
    // "Tiga" back between "Satu" and "Dua", ticked in the same request.
    const both = await call("PATCH", `${base}/${three}`, {
      afterId: one,
      beforeId: two,
      done: true,
    });
    expect(both.status).toBe(200);
    expect(await texts()).toEqual(["Satu", "Tiga", "Dua"]);

    // Only one neighbour, itself as neighbour, or an item of another card: 400.
    expect((await call("PATCH", `${base}/${three}`, { afterId: one })).status).toBe(400);
    expect(
      (await call("PATCH", `${base}/${three}`, { afterId: three, beforeId: null })).status,
    ).toBe(400);
    const other = await addCard(call, "CRD", backlog.id, "Lain");
    const foreign = await call(
      "POST",
      `/api/v1/projects/CRD/cards/${String(other.number)}/checklist`,
      { text: "Asing" },
    );
    const foreignId = (foreign.body as { id: string }).id;
    expect(
      (await call("PATCH", `${base}/${three}`, { afterId: foreignId, beforeId: null })).status,
    ).toBe(400);
    // The stranger cannot reorder the owner's checklist.
    expect(
      (await stranger("PATCH", `${base}/${three}`, { afterId: null, beforeId: one })).status,
    ).toBe(404);
    expect(await texts()).toEqual(["Satu", "Tiga", "Dua"]);
  });
});

describe("card activity (RIZ-109)", () => {
  let call: Call;

  beforeAll(async () => {
    call = await newUser("activity");
    await newProject(call, "ACT");
  });

  it("records create, column moves, priority, due date and archive, newest first", async () => {
    const columns = await columnsOf(call, "ACT");
    const backlog = column(columns, "Backlog");
    const progress = column(columns, "In progress");
    const item = await addCard(call, "ACT", backlog.id, "Riwayat");
    expect(item.activity).toEqual([
      expect.objectContaining({ type: "created", from: null, to: "Backlog" }),
    ]);
    const path = `/api/v1/projects/ACT/cards/${String(item.number)}`;

    await call("POST", `${path}/move`, { columnId: progress.id, afterId: null, beforeId: null });
    await call("PATCH", path, { priority: "high" });
    await call("PATCH", path, { priority: "high", title: "Riwayat lengkap" }); // no change
    await call("PATCH", path, { dueDate: "2026-12-31" });
    await call("PATCH", path, { dueDate: null });
    // Renaming the column later does not rewrite the past.
    await call("PATCH", `/api/v1/projects/ACT/columns/${progress.id}`, { name: "Dikerjakan" });

    const detail = cardDetailSchema.parse((await call("GET", path)).body);
    expect(detail.activity.map(({ type, from, to }) => ({ type, from, to }))).toEqual([
      { type: "due", from: "2026-12-31", to: null },
      { type: "due", from: null, to: "2026-12-31" },
      { type: "priority", from: "none", to: "high" },
      { type: "moved", from: "Backlog", to: "In progress" },
      { type: "created", from: null, to: "Backlog" },
    ]);

    // A progress commit that links the card shows in its history too.
    const commit = await call("POST", "/api/v1/projects/ACT/commits", {
      done: "Bikin riwayat",
      lastPosition: "Panel card",
      nextStep: "Uji",
      cardId: item.id,
    });
    expect(commit.status).toBe(201);
    const withCommit = cardDetailSchema.parse((await call("GET", path)).body);
    expect(withCommit.commits.map((entry) => entry.done)).toEqual(["Bikin riwayat"]);

    expect((await call("POST", `${path}/archive`)).status).toBe(204);
    const rows = await db
      .select({ type: cardActivity.type })
      .from(cardActivity)
      .where(eq(cardActivity.cardId, item.id));
    expect(rows.map((row) => row.type)).toContain("archived");

    // Deleting the card takes its history with it.
    expect((await call("DELETE", path)).status).toBe(204);
    expect(await db.select().from(cardActivity).where(eq(cardActivity.cardId, item.id))).toEqual(
      [],
    );
  });
});
