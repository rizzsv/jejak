import {
  apiErrorSchema,
  boardSchema,
  cardDetailSchema,
  checklistItemSchema,
  labelSchema,
  projectSchema,
} from "@vaaleant/shared";
import type { Board } from "@vaaleant/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createTestApp, unique } from "./helpers";

const { request, signIn } = createTestApp();

let call: ReturnType<typeof asUser>;
let strangerCall: ReturnType<typeof asUser>;

beforeAll(async () => {
  const owner = await signIn(`${unique("boarder")}@example.com`);
  const stranger = await signIn(`${unique("stranger")}@example.com`);
  call = asUser(request, owner.cookie);
  strangerCall = asUser(request, stranger.cookie);
  expect(
    (await strangerCall("POST", "/api/v1/projects", { name: "Lain", key: "LAIN" })).status,
  ).toBe(201);
});

async function newProject(key: string) {
  const created = await call("POST", "/api/v1/projects", { name: `Project ${key}`, key });
  expect(created.status).toBe(201);
  return projectSchema.parse(created.body);
}

async function board(key: string): Promise<Board> {
  const response = await call("GET", `/api/v1/projects/${key}/board`);
  expect(response.status).toBe(200);
  return boardSchema.parse(response.body);
}

async function addCard(key: string, columnId: string, title: string) {
  const response = await call("POST", `/api/v1/projects/${key}/cards`, { columnId, title });
  expect(response.status).toBe(201);
  return cardDetailSchema.parse(response.body);
}

function titlesIn(state: Board, columnId: string) {
  return state.cards.filter((item) => item.columnId === columnId).map((item) => item.title);
}

describe("projects (RIZ-92)", () => {
  it("creates a project with the five default columns in order", async () => {
    const created = await call("POST", "/api/v1/projects", { name: "Vaaleant Web" });
    expect(created.status).toBe(201);
    expect(projectSchema.parse(created.body)).toMatchObject({ key: "VW", name: "Vaaleant Web" });
    expect((await board("VW")).columns.map((column) => column.name)).toEqual([
      "Backlog",
      "To do",
      "In progress",
      "Review",
      "Done",
    ]);
  });

  it("refuses a key that is already used and a name without a usable key", async () => {
    await newProject("DUP");
    const taken = await call("POST", "/api/v1/projects", { name: "Lagi", key: "DUP" });
    expect(taken.status).toBe(409);
    expect(apiErrorSchema.parse(taken.body).error.fields).toHaveProperty("key");
    const noKey = await call("POST", "/api/v1/projects", { name: "123" });
    expect(noKey.status).toBe(400);
  });
});

describe("board and cards (RIZ-99, RIZ-100)", () => {
  it("numbers cards uniquely even when they are created at the same time", async () => {
    await newProject("NUM");
    const [todo] = (await board("NUM")).columns;
    if (!todo) throw new Error("no column");
    const created = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((n) => addCard("NUM", todo.id, `Card ${String(n)}`)),
    );
    expect(created.map((item) => item.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("moves a card with one write and keeps the exact order after reload", async () => {
    await newProject("MOV");
    const { columns } = await board("MOV");
    const [backlog, todo] = columns;
    if (!backlog || !todo) throw new Error("no columns");
    const a = await addCard("MOV", backlog.id, "A");
    const b = await addCard("MOV", backlog.id, "B");
    const c = await addCard("MOV", backlog.id, "C");
    expect(titlesIn(await board("MOV"), backlog.id)).toEqual(["A", "B", "C"]);

    // C between A and B.
    const moved = await call("POST", `/api/v1/projects/MOV/cards/${String(c.number)}/move`, {
      columnId: backlog.id,
      afterId: a.id,
      beforeId: b.id,
    });
    expect(moved.status).toBe(200);
    expect(titlesIn(await board("MOV"), backlog.id)).toEqual(["A", "C", "B"]);

    // A to the empty To do column, then B on top of it.
    await call("POST", `/api/v1/projects/MOV/cards/${String(a.number)}/move`, {
      columnId: todo.id,
      afterId: null,
      beforeId: null,
    });
    await call("POST", `/api/v1/projects/MOV/cards/${String(b.number)}/move`, {
      columnId: todo.id,
      afterId: null,
      beforeId: a.id,
    });
    const after = await board("MOV");
    expect(titlesIn(after, backlog.id)).toEqual(["C"]);
    expect(titlesIn(after, todo.id)).toEqual(["B", "A"]);

    // A neighbour that is not in the target column is refused.
    const wrong = await call("POST", `/api/v1/projects/MOV/cards/${String(c.number)}/move`, {
      columnId: backlog.id,
      afterId: a.id,
      beforeId: null,
    });
    expect(wrong.status).toBe(400);
  });

  it("updates every card field and stores markdown as written", async () => {
    await newProject("UPD");
    const [col] = (await board("UPD")).columns;
    if (!col) throw new Error("no column");
    const item = await addCard("UPD", col.id, "Awal");
    const label = labelSchema.parse(
      (await call("POST", "/api/v1/projects/UPD/labels", { name: "backend", color: "teal" })).body,
    );
    const description = "## Catatan\n\n<script>alert(1)</script> tetap mentah";
    const updated = await call("PATCH", `/api/v1/projects/UPD/cards/${String(item.number)}`, {
      title: "Judul baru",
      description,
      priority: "high",
      dueDate: "2026-12-31",
      labelIds: [label.id],
    });
    expect(updated.status).toBe(200);
    expect(cardDetailSchema.parse(updated.body)).toMatchObject({
      title: "Judul baru",
      description,
      priority: "high",
      dueDate: "2026-12-31",
      labelIds: [label.id],
    });

    // Renaming the label changes it for every card at once.
    await call("PATCH", `/api/v1/projects/UPD/labels/${label.id}`, { name: "api" });
    const state = await board("UPD");
    expect(state.labels).toEqual([{ id: label.id, name: "api", color: "teal" }]);
    expect(state.cards[0]?.labelIds).toEqual([label.id]);

    const duplicate = await call("POST", "/api/v1/projects/UPD/labels", {
      name: "api",
      color: "rose",
    });
    expect(duplicate.status).toBe(409);
  });

  it("keeps a checklist and summarises it on the board", async () => {
    await newProject("CHK");
    const [col] = (await board("CHK")).columns;
    if (!col) throw new Error("no column");
    const item = await addCard("CHK", col.id, "Dengan checklist");
    const path = `/api/v1/projects/CHK/cards/${String(item.number)}/checklist`;
    const one = checklistItemSchema.parse((await call("POST", path, { text: "Satu" })).body);
    await call("POST", path, { text: "Dua" });
    expect((await call("PATCH", `${path}/${one.id}`, { done: true })).status).toBe(200);
    expect((await board("CHK")).cards[0]?.checklist).toEqual({ done: 1, total: 2 });
    expect((await call("DELETE", `${path}/${one.id}`)).status).toBe(204);
    expect((await board("CHK")).cards[0]?.checklist).toEqual({ done: 0, total: 1 });
  });

  it("archives a card off the board and deletes a card for good", async () => {
    await newProject("ARV");
    const [col] = (await board("ARV")).columns;
    if (!col) throw new Error("no column");
    const keep = await addCard("ARV", col.id, "Arsip");
    const gone = await addCard("ARV", col.id, "Hapus");
    expect(
      (await call("POST", `/api/v1/projects/ARV/cards/${String(keep.number)}/archive`)).status,
    ).toBe(204);
    expect((await call("DELETE", `/api/v1/projects/ARV/cards/${String(gone.number)}`)).status).toBe(
      204,
    );
    expect((await board("ARV")).cards).toEqual([]);
    expect((await call("GET", `/api/v1/projects/ARV/cards/${String(keep.number)}`)).status).toBe(
      404,
    );
  });

  it("never exposes or changes another user's board, cards or labels", async () => {
    await newProject("PRV");
    const [col] = (await board("PRV")).columns;
    if (!col) throw new Error("no column");
    const item = await addCard("PRV", col.id, "Rahasia");
    const label = labelSchema.parse(
      (await call("POST", "/api/v1/projects/PRV/labels", { name: "milik", color: "sky" })).body,
    );

    expect((await strangerCall("GET", "/api/v1/projects/PRV/board")).status).toBe(404);
    expect(
      (await strangerCall("GET", `/api/v1/projects/PRV/cards/${String(item.number)}`)).status,
    ).toBe(404);
    expect(
      (
        await strangerCall("PATCH", `/api/v1/projects/PRV/cards/${String(item.number)}`, {
          title: "x",
        })
      ).status,
    ).toBe(404);
    expect((await strangerCall("DELETE", `/api/v1/projects/PRV/labels/${label.id}`)).status).toBe(
      404,
    );

    // Through the stranger's own project: ids from the owner's project are refused.
    const strangerBoard = boardSchema.parse(
      (await strangerCall("GET", "/api/v1/projects/LAIN/board")).body,
    );
    const [ownCol] = strangerBoard.columns;
    if (!ownCol) throw new Error("no column");
    const ownCard = cardDetailSchema.parse(
      (
        await strangerCall("POST", "/api/v1/projects/LAIN/cards", {
          columnId: ownCol.id,
          title: "x",
        })
      ).body,
    );
    const stolenLabel = await strangerCall(
      "PATCH",
      `/api/v1/projects/LAIN/cards/${String(ownCard.number)}`,
      {
        labelIds: [label.id],
      },
    );
    expect(stolenLabel.status).toBe(400);
    const intoForeignColumn = await strangerCall("POST", "/api/v1/projects/LAIN/cards", {
      columnId: col.id,
      title: "x",
    });
    expect(intoForeignColumn.status).toBe(400);
    expect(
      (await strangerCall("PATCH", `/api/v1/projects/LAIN/labels/${label.id}`, { name: "x" }))
        .status,
    ).toBe(404);
    // The owner's card is untouched.
    expect(
      cardDetailSchema.parse(
        (await call("GET", `/api/v1/projects/PRV/cards/${String(item.number)}`)).body,
      ).labelIds,
    ).toEqual([]);
  });
});
