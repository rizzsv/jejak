import { expect, test } from "@playwright/test";
import type { APIRequestContext, BrowserContext, Page, TestInfo } from "@playwright/test";
import { generateNKeysBetween } from "fractional-indexing";
import { e2eEmail, queryLocalD1 } from "./local-db";
import { signIn } from "./sign-in";

/*
 * Phase 5, Kanban board (RIZ-99 to RIZ-109), in the browser against the real local API. One user
 * and one sign-in per browser for the whole file (scope "kanban"): magic links are rate limited per
 * IP and every spec file shares that budget. Each test works in its own project.
 * Desktop covers columns, quick create, drag by mouse and keyboard, the failed-move rollback,
 * filters, card IDs, the panel and history; the phone covers the column tabs; a Chromium touch
 * context covers a long-press drag next to a swipe that must only scroll (WebKit in Playwright
 * cannot send touch events).
 */
test.setTimeout(180_000);
// One at a time: the tests seed and read the local D1 through wrangler, which does not take two
// writers at once.
test.describe.configure({ mode: "default" });

const ORIGIN = { Origin: "http://localhost:5173" };

type Session = Awaited<ReturnType<BrowserContext["storageState"]>>;
const sessions = new Map<string, { email: string; state: Session }>();

/** Signs in on the first test of a browser and reuses that session in the next ones. */
async function signInOnce(page: Page, testInfo: TestInfo): Promise<string> {
  const known = sessions.get(testInfo.project.name);
  if (known) {
    await page.context().addCookies(known.state.cookies);
    return known.email;
  }
  const email = e2eEmail(testInfo.project.name, `kanban-${String(testInfo.retry)}`);
  queryLocalD1(`DELETE FROM user WHERE email = '${email}'`);
  await signIn(page, email);
  sessions.set(testInfo.project.name, { email, state: await page.context().storageState() });
  return email;
}

interface Column {
  id: string;
  name: string;
}

async function api<T>(
  request: APIRequestContext,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(`/api/v1${path}`, {
    method,
    headers: ORIGIN,
    ...(data === undefined ? {} : { data }),
  });
  expect(response.ok(), `${method} ${path} → ${String(response.status())}`).toBe(true);
  return (response.status() === 204 ? null : await response.json()) as T;
}

async function columns(request: APIRequestContext, key: string) {
  return (await api<{ columns: Column[] }>(request, "GET", `/projects/${key}/board`)).columns;
}

function column(page: Page, name: string) {
  return page.locator("section[data-column-id]").filter({
    has: page.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) }),
  });
}

async function cardNumbers(page: Page, name: string) {
  return column(page, name)
    .locator("[data-card-number]")
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-card-number")));
}

async function columnNames(page: Page) {
  return page
    .locator("section[data-column-id] h2 > span:first-child")
    .evaluateAll((names) => names.map((name) => name.textContent));
}

/**
 * Drags with real mouse events, in steps and with short pauses: dnd-kit measures the drop
 * targets a frame after the drag starts and settles "over" on the next move.
 */
async function mouseDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, from.y + 8, { steps: 4 });
  await page.waitForTimeout(100);
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.waitForTimeout(100);
  await page.mouse.move(to.x + 2, to.y + 2, { steps: 2 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}

async function centre(locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("columns, quick create, drag, filters, card IDs, panel and history", async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "desktop journey; phones below");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const key = "KBN";
  await signInOnce(page, testInfo);
  const request = page.request;
  await api(request, "POST", "/projects", { name: "Kanban", key });
  await api(request, "POST", "/projects", { name: "Lain", key: "LAIN" });
  await page.goto(`/p/${key}/board`);

  // RIZ-104: add a column, rename it inline, move it by the menu, all kept after reload.
  await page.getByRole("button", { name: "Tambah kolom" }).click();
  const newColumn = page.getByRole("textbox", { name: "Tambah kolom" });
  await newColumn.fill("QA");
  await newColumn.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: /^QA/ })).toBeVisible();
  await newColumn.press("Escape");
  await page.getByRole("button", { name: "Atur kolom QA" }).click();
  await page.getByRole("menuitem", { name: "Ubah nama" }).click();
  const rename = page.getByRole("textbox", { name: "Nama kolom" });
  await rename.fill("Testing");
  await rename.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: /^Testing/ })).toBeVisible();
  await page.getByRole("button", { name: "Atur kolom Testing" }).click();
  await page.getByRole("menuitem", { name: "Geser ke kiri" }).click();
  await expect
    .poll(() => columnNames(page))
    .toEqual(["Backlog", "To do", "In progress", "Review", "Testing", "Done"]);
  // Rename with Esc cancels.
  await page.getByRole("button", { name: "Atur kolom Testing" }).click();
  await page.getByRole("menuitem", { name: "Ubah nama" }).click();
  await rename.fill("Batal");
  await rename.press("Escape");
  await expect(page.getByRole("heading", { level: 2, name: /^Testing/ })).toBeVisible();

  // Reorder by dragging the column handle with the mouse: In progress before Backlog. Adding the
  // column scrolled the board to the right; back to the start so both handles are on screen.
  await page.getByRole("region", { name: "Board" }).evaluate((element) => {
    element.scrollLeft = 0;
  });
  await mouseDrag(
    page,
    await centre(page.getByRole("button", { name: "Geser kolom In progress" })),
    await centre(page.getByRole("button", { name: "Geser kolom Backlog" })),
  );
  const dragged = ["In progress", "Backlog", "To do", "Review", "Testing", "Done"];
  await expect.poll(() => columnNames(page)).toEqual(dragged);
  await page.reload();
  await expect.poll(() => columnNames(page)).toEqual(dragged);
  // Back to the usual order for the rest of the journey.
  const ids = await columns(request, key);
  const byName = (name: string) => {
    const found = ids.find((item) => item.name === name);
    if (!found) throw new Error(name);
    return found;
  };
  await api(request, "PATCH", `/projects/${key}/columns/${byName("In progress").id}`, {
    afterId: byName("To do").id,
    beforeId: byName("Review").id,
  });
  await page.reload();
  await expect
    .poll(() => columnNames(page))
    .toEqual(["Backlog", "To do", "In progress", "Review", "Testing", "Done"]);

  // RIZ-106: C opens the field; five cards in a row without the mouse, shown at once, numbered by
  // the server in the order they were typed.
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("c");
  const add = page.getByRole("textbox", { name: "Tambah card ke Backlog" });
  await expect(add).toBeFocused();
  for (const title of ["Satu", "Dua", "Tiga", "Empat", "Lima"]) {
    await page.keyboard.type(title);
    await page.keyboard.press("Enter");
  }
  await expect(column(page, "Backlog").locator("[data-card-number]")).toHaveCount(5);
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["1", "2", "3", "4", "5"]);
  await expect(page.getByRole("button", { name: `${key}-5 Lima` })).toBeVisible();
  // Shift+Enter saves and opens the new card.
  await page.keyboard.type("Enam");
  await page.keyboard.press("Shift+Enter");
  await expect(page).toHaveURL(new RegExp(`card=${key}-6$`));
  await expect(page.getByRole("dialog", { name: `Card ${key}-6` })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/card=/);

  // C in a focused column adds there (RIZ-106).
  await page.getByRole("button", { name: `${key}-1 Satu` }).focus();
  await page.getByRole("button", { name: "Atur kolom To do" }).focus();
  await page.keyboard.press("c");
  await expect(page.getByRole("textbox", { name: "Tambah card ke To do" })).toBeFocused();
  await page.keyboard.press("Escape");

  // RIZ-103: drag a card with the mouse into another column; kept after reload.
  await mouseDrag(
    page,
    await centre(page.getByRole("button", { name: `${key}-1 Satu` })),
    await centre(column(page, "In progress").locator("div").last()),
  );
  await expect.poll(() => cardNumbers(page, "In progress")).toEqual(["1"]);
  await page.reload();
  await expect.poll(() => cardNumbers(page, "In progress")).toEqual(["1"]);

  // Shift+Right moves the selected card to the next column, focus stays on it.
  const two = page.getByRole("button", { name: `${key}-2 Dua` });
  await two.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => cardNumbers(page, "To do")).toEqual(["2"]);
  await expect(two).toBeFocused();
  await page.reload();
  await expect.poll(() => cardNumbers(page, "To do")).toEqual(["2"]);

  // A failed move goes back where it was and says so (optimistic rollback, RIZ-103).
  await page.route(`**/api/v1/projects/${key}/cards/*/move`, (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "internal", message: "boom" } }),
    }),
  );
  await page.getByRole("button", { name: `${key}-3 Tiga` }).focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.getByText("Card gagal dipindah dan dikembalikan ke tempatnya.")).toBeVisible();
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["3", "4", "5", "6"]);
  expect(await cardNumbers(page, "To do")).toEqual(["2"]);
  await page.unroute(`**/api/v1/projects/${key}/cards/*/move`);
  await page.reload();
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["3", "4", "5", "6"]);

  // RIZ-107: labels and priority are multi-select; AND across, OR within; kept in the URL.
  const ui = await api<{ id: string }>(request, "POST", `/projects/${key}/labels`, {
    name: "ui",
    color: "sky",
  });
  const backend = await api<{ id: string }>(request, "POST", `/projects/${key}/labels`, {
    name: "backend",
    color: "teal",
  });
  await api(request, "PATCH", `/projects/${key}/cards/3`, { labelIds: [ui.id], priority: "high" });
  await api(request, "PATCH", `/projects/${key}/cards/4`, { labelIds: [backend.id] });
  await api(request, "PATCH", `/projects/${key}/cards/5`, {
    description: "Perlu cek ulang callback OAuth di Worker",
  });
  await page.reload();
  await page.getByRole("button", { name: "Label" }).click();
  await page.getByRole("checkbox", { name: "ui" }).click();
  await page.getByRole("checkbox", { name: "backend" }).click();
  await page.keyboard.press("Escape");
  await expect(column(page, "Backlog").getByRole("heading", { level: 2 })).toContainText(
    "2 dari 4",
  );
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["3", "4"]);
  await page.getByRole("button", { name: "Prioritas" }).click();
  await page.getByRole("checkbox", { name: "Tinggi" }).click();
  await page.keyboard.press("Escape");
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["3"]);
  await page.reload();
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["3"]);
  await page.getByRole("button", { name: "Hapus filter" }).first().click();
  // "/" focuses the search; the description is searched too.
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: /Cari judul/ })).toBeFocused();
  await page.keyboard.type("callback oauth");
  await expect.poll(() => cardNumbers(page, "Backlog")).toEqual(["5"]);
  await page.getByRole("button", { name: "Hapus filter" }).first().click();

  // RIZ-108: typing the ID in the palette opens that card's panel.
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(`${key.toLowerCase()}-4`);
  await expect(page.getByRole("option", { name: new RegExp(`Empat.*${key}-4`) })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`card=${key}-4$`));
  const panel = page.getByRole("dialog", { name: `Card ${key}-4` });
  await expect(panel).toBeVisible();

  // Copy the ID from the panel header and with Ctrl+. (RIZ-108).
  await panel.getByRole("button", { name: `Salin ID ${key}-4` }).click();
  await expect(page.getByText("ID disalin").first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${key}-4`);
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await page.keyboard.press("Control+.");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${key}-4`);

  // RIZ-105: J and K walk the column; text autosaves after typing stops, without leaving the field.
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`card=${key}-5$`));
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await expect(page).toHaveURL(new RegExp(`card=${key}-3$`));
  const three = page.getByRole("dialog", { name: `Card ${key}-3` });
  const titleField = three.getByRole("textbox", { name: "Judul" });
  await titleField.fill("Tiga diubah");
  await expect(three.getByRole("status")).toHaveText("Tersimpan", { timeout: 5000 });
  await expect(titleField).toBeFocused();
  // Esc returns focus to the card on the board.
  await titleField.press("Escape");
  await expect(page.getByRole("button", { name: `${key}-3 Tiga diubah` })).toBeFocused();

  // RIZ-109: moves and changes show in the card's history, newest first.
  await page.getByRole("button", { name: `${key}-3 Tiga diubah` }).press("Shift+ArrowRight");
  await expect.poll(() => cardNumbers(page, "To do")).toEqual(["2", "3"]);
  await page.goto(`/p/${key}/board?card=${key}-3`);
  const history = page
    .getByRole("dialog", { name: `Card ${key}-3` })
    .locator("ol")
    .last();
  await expect(history.locator("li").first()).toContainText("Dipindah dari Backlog ke To do");
  await expect(history).toContainText("Prioritas diubah dari Tanpa prioritas ke Tinggi");
  await expect(history.locator("li").last()).toContainText("Card dibuat di Backlog");

  // RIZ-105: the checklist is reordered from the panel, by mouse or keyboard, and keeps its order.
  const threePanel = page.getByRole("dialog", { name: `Card ${key}-3` });
  const addItem = threePanel.getByRole("textbox", { name: /Tambah item/ });
  const items = () =>
    threePanel
      .locator("[data-checklist-item]")
      .evaluateAll((rows) => rows.map((row) => row.textContent.trim()));
  for (const [index, text] of ["Satu", "Dua", "Tiga"].entries()) {
    await addItem.fill(text);
    await addItem.press("Enter");
    await expect.poll(async () => (await items()).length).toBe(index + 1);
  }
  await threePanel.getByRole("button", { name: "Turunkan item Satu" }).click();
  await expect.poll(items).toEqual(["Dua", "Satu", "Tiga"]);
  // Focus stays on the moved item, so Enter moves it again; at the end it goes to "Naikkan".
  await expect(threePanel.getByRole("button", { name: "Turunkan item Satu" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(items).toEqual(["Dua", "Tiga", "Satu"]);
  await expect(threePanel.getByRole("button", { name: "Turunkan item Satu" })).toBeDisabled();
  await expect(threePanel.getByRole("button", { name: "Naikkan item Satu" })).toBeFocused();
  // A failed save puts the list back and says so.
  await page.route("**/api/v1/projects/*/cards/*/checklist/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "internal", message: "boom" } }),
        })
      : route.fallback(),
  );
  await threePanel.getByRole("button", { name: "Turunkan item Dua" }).click();
  await expect(page.getByText("Perubahan belum tersimpan. Coba lagi.").first()).toBeVisible();
  await expect.poll(items).toEqual(["Dua", "Tiga", "Satu"]);
  await page.unroute("**/api/v1/projects/*/cards/*/checklist/*");
  await page.reload();
  await expect.poll(items).toEqual(["Dua", "Tiga", "Satu"]);
  await page.keyboard.press("Escape");

  // RIZ-104: delete a column with cards; they go to the chosen column.
  await page.getByRole("button", { name: "Atur kolom To do" }).click();
  await page.getByRole("menuitem", { name: "Hapus kolom" }).click();
  const remove = page.getByRole("dialog", { name: "Hapus kolom To do?" });
  await expect(remove).toContainText("2 card di kolom ini dipindah");
  await remove.getByRole("combobox", { name: "Pindahkan card ke" }).click();
  await page.getByRole("option", { name: "Testing" }).click();
  await remove.getByRole("button", { name: "Hapus kolom" }).click();
  await expect(page.getByText("Kolom To do dihapus")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^To do/ })).toHaveCount(0);
  await expect.poll(() => cardNumbers(page, "Testing")).toEqual(["2", "3"]);

  // The last column cannot go: the item is disabled and says why.
  const remaining = await columns(request, key);
  const keep = remaining[0]?.id ?? "";
  for (const item of remaining.slice(1)) {
    await api(request, "DELETE", `/projects/${key}/columns/${item.id}?moveCardsTo=${keep}`);
  }
  await page.reload();
  await page.getByRole("button", { name: /^Atur kolom/ }).click();
  const last = page.getByRole("menuitem", { name: /Hapus kolom/ });
  await expect(last).toBeDisabled();
  await expect(last).toContainText("Board butuh minimal satu kolom.");
  await page.keyboard.press("Escape");

  // RIZ-106: "Card baru" in the palette, with a choice of project and column.
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("Card baru");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Card baru" });
  await expect(dialog.getByRole("textbox", { name: "Judul" })).toBeFocused();
  await dialog.getByRole("combobox", { name: "Project" }).click();
  await page.getByRole("option", { name: "Lain" }).click();
  await dialog.getByRole("combobox", { name: "Kolom" }).click();
  await page.getByRole("option", { name: "Review" }).click();
  await dialog.getByRole("textbox", { name: "Judul" }).fill("Dari palet");
  await dialog.getByRole("button", { name: "Buat card" }).click();
  await expect(page.getByText("Card LAIN-1 dibuat")).toBeVisible();
  const other = await api<{ cards: { number: number; columnId: string }[]; columns: Column[] }>(
    request,
    "GET",
    "/projects/LAIN/board",
  );
  expect(other.cards).toEqual([
    expect.objectContaining({
      number: 1,
      columnId: other.columns.find((item) => item.name === "Review")?.id,
    }),
  ]);
});

test("200 cards in one column render lazily and scroll", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "one browser is enough for volume");
  const key = "VOL";
  const email = await signInOnce(page, testInfo);
  await api(page.request, "POST", "/projects", { name: "Volume", key });
  const [backlog] = await columns(page.request, key);
  if (!backlog) throw new Error("no column");
  const [project] = queryLocalD1<{ id: string }>(
    `SELECT p.id FROM project p JOIN user u ON u.id = p.user_id WHERE u.email = '${email}' AND p.key = '${key}'`,
  );
  if (!project) throw new Error("no project");
  const keys = generateNKeysBetween(null, null, 200);
  const now = Date.now();
  const rows = keys.map(
    (position, index) =>
      `('vol-${String(index)}-${String(now)}', '${project.id}', '${backlog.id}', ${String(index + 1)}, 'Card volume ${String(index + 1)}', '${position}', ${String(now)}, ${String(now)})`,
  );
  queryLocalD1(
    `INSERT INTO card (id, project_id, column_id, number, title, position, created_at, updated_at) VALUES ${rows.join(",")}; UPDATE project SET card_seq = 200 WHERE id = '${project.id}';`,
  );
  await page.goto(`/p/${key}/board`);
  const cards = column(page, "Backlog").locator("[data-card-number]");
  await expect(cards).toHaveCount(200);
  await expect(cards.first()).toHaveClass(/card-lazy/);
  // Scroll the page through the whole column and count frames (a rough smoothness check in CI).
  const result = await page.evaluate(async () => {
    const frames: number[] = [];
    let last = performance.now();
    let running = true;
    const tick = (time: number) => {
      frames.push(time - last);
      last = time;
      if (running) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    for (let step = 0; step < 60; step += 1) {
      window.scrollBy(0, 200);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    running = false;
    const sorted = [...frames].sort((a, b) => a - b);
    return { frames: frames.length, p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0 };
  });
  testInfo.annotations.push({ type: "scroll", description: JSON.stringify(result) });
  expect(result.frames).toBeGreaterThan(50);
  await expect(page.getByRole("button", { name: `${key}-200 Card volume 200` })).toBeAttached();
});

test("phone: one column per screen with the columns as tabs", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-webkit", "phone layout");
  const key = "HPK";
  await signInOnce(page, testInfo);
  await api(page.request, "POST", "/projects", { name: "Ponsel", key });
  const [backlog] = await columns(page.request, key);
  if (!backlog) throw new Error("no column");
  await api(page.request, "POST", `/projects/${key}/cards`, {
    columnId: backlog.id,
    title: "Geser aku",
  });
  await page.goto(`/p/${key}/board`);

  // RIZ-102: one column per screen, the columns as tabs above.
  const tabs = page.getByRole("navigation", { name: "Kolom board" });
  await expect(tabs.getByRole("button", { name: /^Backlog/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await tabs.getByRole("button", { name: /^Review/ }).click();
  await expect(tabs.getByRole("button", { name: /^Review/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect
    .poll(async () => (await column(page, "Review").boundingBox())?.x ?? -99)
    .toBeGreaterThan(-2);
  await expect
    .poll(async () => (await column(page, "Review").boundingBox())?.x ?? 999)
    .toBeLessThan(40);
  // Swiping back shows Backlog again and its tab becomes current.
  await page.getByRole("region", { name: "Board" }).evaluate((element) => {
    element.scrollLeft = 0;
  });
  await expect(tabs.getByRole("button", { name: /^Backlog/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
});

test("touch: a swipe scrolls the board, a long press drags a card (Chromium touch)", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "needs Chromium touch events");
  const key = "TCH";
  await signInOnce(page, testInfo);
  await api(page.request, "POST", "/projects", { name: "Sentuh", key });
  const [backlog] = await columns(page.request, key);
  if (!backlog) throw new Error("no column");
  for (const title of ["Tekan lama", "Bawah"]) {
    await api(page.request, "POST", `/projects/${key}/cards`, { columnId: backlog.id, title });
  }
  const phone = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL: "http://localhost:5173",
    locale: "id-ID",
  });
  const touchPage = await phone.newPage();
  await touchPage.goto(`/p/${key}/board`);
  const card = touchPage.getByRole("button", { name: `${key}-1 Tekan lama` });
  await expect(card).toBeVisible();
  const cdp = await phone.newCDPSession(touchPage);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const start = await centre(card);
  const scroller = touchPage.getByRole("region", { name: "Board" });

  // A quick horizontal swipe on the card scrolls the board and leaves the card where it is.
  await touch("touchStart", start.x, start.y);
  for (let step = 1; step <= 10; step += 1) {
    await touch("touchMove", start.x - step * 25, start.y);
  }
  await touch("touchEnd", 0, 0);
  // The board keeps snapping for a moment after the finger lifts; wait until it rests on the next
  // column, or the snap animation would override the tab's scroll below.
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await scroller.evaluate((element) => element.scrollLeft);
        const settled = now === last && now > 50;
        last = now;
        return settled;
      },
      { intervals: [150] },
    )
    .toBe(true);
  expect(await cardNumbers(touchPage, "Backlog")).toEqual(["1", "2"]);

  // A long press then a move drags the lower card above the other. (Within one column: near the
  // screen edge the board auto-scrolls while dragging, which makes a cross-column drop land on a
  // column the test cannot predict.)
  await touchPage
    .getByRole("navigation", { name: "Kolom board" })
    .getByRole("button", { name: /^Backlog/ })
    .tap();
  // The tab scrolls the Backlog column back into view (it stops at the board's padding).
  await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeLessThan(40);
  await touchPage.waitForTimeout(300);
  const from = await centre(touchPage.getByRole("button", { name: `${key}-2 Bawah` }));
  const above = await card.boundingBox();
  if (!above) throw new Error("no card");
  const target = { x: from.x, y: above.y + 4 };
  await touch("touchStart", from.x, from.y);
  await touchPage.waitForTimeout(400);
  for (let step = 1; step <= 15; step += 1) {
    await touch(
      "touchMove",
      from.x + ((target.x - from.x) * step) / 15,
      from.y + ((target.y - from.y) * step) / 15,
    );
    await touchPage.waitForTimeout(16);
  }
  await touchPage.waitForTimeout(200);
  await touch("touchEnd", 0, 0);
  await expect.poll(() => cardNumbers(touchPage, "Backlog")).toEqual(["2", "1"]);
  await touchPage.reload();
  await expect.poll(() => cardNumbers(touchPage, "Backlog")).toEqual(["2", "1"]);
  await phone.close();
});
