import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { e2eEmail, queryLocalD1 } from "./local-db";
import { signIn } from "./sign-in";

/*
 * The Phase 2 loop end to end, as one fresh user per browser (scope "workflow", removed by global
 * setup): create a project, fill the board, move a card by keyboard, edit it in the panel, commit
 * progress, see it in the banner and the timeline, write a document with autosave and versions,
 * link it to a card, confirm another user's data stays out of reach, manage the project from the
 * dashboard (edit, archive, restore, delete), then rename and delete the account in Settings
 * (RIZ-91). One sign-in per browser:
 * magic-link verification is rate limited per IP.
 */
// One long journey on purpose (one sign-in per browser); about two minutes on a laptop.
test.setTimeout(180_000);

async function columnCards(page: Page, column: string) {
  return page
    .getByRole("region", { name: new RegExp(`^${column}`) })
    .locator("[data-card-number]")
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-card-number")));
}

test("project, board, card panel, commit, timeline, documents and isolation", async ({
  page,
}, testInfo) => {
  const mobile = testInfo.project.name === "mobile-webkit";
  const key = mobile ? "WFM" : "WFD";
  // One user per attempt, removed before it starts: a retry never inherits the failed attempt's
  // project, cards or documents (global setup also removes them before every run).
  const email = e2eEmail(testInfo.project.name, `workflow-${String(testInfo.retry)}`);
  queryLocalD1(`DELETE FROM user WHERE email = '${email}'`);
  await signIn(page, email);

  // Dashboard: no projects yet, create one (RIZ-92).
  await expect(page.getByRole("heading", { name: "Belum ada project" })).toBeVisible();
  await page.getByRole("button", { name: "Buat project pertama" }).click();
  const create = page.getByRole("dialog", { name: "Buat project" });
  await create.getByLabel("Nama project").fill("Alur Kerja");
  await expect(create.getByLabel("Key")).toHaveValue("AK"); // suggested from the name
  await create.getByLabel("Key").fill(key);
  await create.getByRole("radio", { name: "Teal" }).check({ force: true });
  await create.getByRole("button", { name: "Buat project" }).click();
  await expect(page).toHaveURL(new RegExp(`/p/${key}/board$`));
  await expect(page.getByRole("heading", { level: 1, name: "Alur Kerja" })).toBeVisible();

  // Five default columns, inline add card (RIZ-100).
  for (const name of ["Backlog", "To do", "In progress", "Review", "Done"]) {
    await expect(
      page.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) }),
    ).toBeVisible();
  }
  // First run (RIZ-98): a hint in the empty Backlog on a keyboard device, and C opens the field.
  if (!mobile) {
    await expect(page.getByRole("region", { name: /^Backlog/ })).toContainText(
      "Tekan C untuk menambah card.",
    );
    await page.keyboard.press("c");
    await expect(page.getByRole("textbox", { name: "Tambah card ke Backlog" })).toBeFocused();
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Tambah card ke Backlog" }).click();
  const title = page.getByRole("textbox", { name: "Tambah card ke Backlog" });
  await title.fill("Card pertama");
  await title.press("Enter");
  await expect(page.getByRole("button", { name: `${key}-1 Card pertama` })).toBeVisible();
  await title.fill("Card kedua");
  await title.press("Enter");
  await expect(page.getByRole("button", { name: `${key}-2 Card kedua` })).toBeVisible();
  await title.press("Escape");
  expect(await columnCards(page, "Backlog")).toEqual(["1", "2"]);

  // After the first card, a one-line hint near "Commit progress" (RIZ-98). Dismissed once, it
  // stays gone: stored per user on the server, checked again after the reload below.
  const commitHint = page.getByText(/^Selesai kerja\? Commit progress/);
  await expect(commitHint).toBeVisible();
  await page.getByRole("button", { name: "Tutup petunjuk" }).click();
  await expect(commitHint).toBeHidden();

  // No horizontal page scroll: the columns scroll inside the board only.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // Keyboard move (RIZ-103): Space picks up, arrow moves, Space drops. One write; survives reload.
  const second = page.getByRole("button", { name: `${key}-2 Card kedua` });
  await second.focus();
  await page.keyboard.press("Space");
  // dnd-kit starts listening for arrow keys one task after the drag starts (KeyboardSensor attaches
  // its keydown listener in a setTimeout), so wait for the picked-up state before moving, and for
  // the card to have moved up before dropping. A person cannot type fast enough to hit this.
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(() => second.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).m42))
    .toBeLessThan(0);
  await page.keyboard.press("Space");
  await expect(second).not.toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => columnCards(page, "Backlog")).toEqual(["2", "1"]);
  await page.reload();
  await expect.poll(() => columnCards(page, "Backlog")).toEqual(["2", "1"]);
  await expect(commitHint).toBeHidden();
  expect(
    queryLocalD1(
      `SELECT h.hint FROM user_hint h JOIN user u ON u.id = h.user_id WHERE u.email = '${email}'`,
    ),
  ).toEqual([{ hint: "commit-progress" }]);

  // Card panel (RIZ-105): URL holds the card; description saves on blur and renders sanitized.
  await page.getByRole("button", { name: `${key}-1 Card pertama` }).click();
  await expect(page).toHaveURL(new RegExp(`card=${key}-1$`)); // the card ID (RIZ-105)
  const panel = page.getByRole("dialog", { name: `Card ${key}-1` });
  await panel
    .getByPlaceholder(/Tulis dalam markdown/)
    .fill("## Rencana\n\n<script>window.__x=1</script>**tebal**");
  await panel.getByRole("textbox", { name: /Tambah item/ }).click(); // blur saves
  await expect(panel.getByRole("status")).toHaveText("Tersimpan");
  await panel.getByRole("textbox", { name: /Tambah item/ }).fill("Langkah satu");
  await panel.getByRole("textbox", { name: /Tambah item/ }).press("Enter");
  await expect(panel.getByText("Langkah satu")).toBeVisible();
  await panel.getByRole("button", { name: "Pratinjau" }).click();
  await expect(panel.getByRole("heading", { name: "Rencana" })).toBeVisible();
  await expect(panel.locator("script")).toHaveCount(0);
  expect(await page.evaluate(() => (window as { __x?: number }).__x)).toBeUndefined();
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/card=/);

  // Commit progress (RIZ-122): required fields, linked card, toast, banner (RIZ-124).
  await page.getByRole("button", { name: "Commit progress" }).click();
  const commit = page.getByRole("dialog", { name: "Commit progress" });
  await commit.getByRole("button", { name: "Simpan commit" }).click();
  await expect(commit.getByText("Yang selesai wajib diisi.")).toBeVisible();
  await commit.getByLabel("Apa yang selesai").fill("Board terisi dua card");
  await commit.getByLabel("Posisi terakhir").fill("Card kedua sudah di atas");
  await commit.getByLabel("Langkah berikutnya").fill("Tulis catatan teknis");
  await commit.getByLabel(/Card terkait/).click();
  await page.getByRole("option", { name: `${key}-1 Card pertama` }).click();
  await commit.getByLabel("Langkah berikutnya").press("Control+Enter");
  await expect(page.getByText("Progress tersimpan")).toBeVisible();
  const banner = page.getByRole("region", { name: "Terakhir kamu di sini" });
  await expect(banner).toContainText("Card kedua sudah di atas");
  await expect(banner).toContainText("Tulis catatan teknis");
  await expect(banner.getByRole("link")).toContainText(`${key}-1`);
  await expect(page.getByText("Commit terakhir hari ini")).toBeVisible();

  // Timeline (RIZ-123).
  await page.getByRole("link", { name: "Progress" }).click();
  await expect(page.getByRole("heading", { name: "Hari ini" })).toBeVisible();
  await expect(page.getByText("Board terisi dua card")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ubah commit/ })).toBeVisible();

  // Shortcuts (RIZ-97): "?" lists them from the registry; G then D switches tab without a reload.
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Shortcut keyboard" });
  await expect(help).toContainText("Commit progress");
  await expect(help).toContainText("Ke Dokumen");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await page.evaluate(() => {
    (window as { __sameDocument?: boolean }).__sameDocument = true;
  });
  await page.keyboard.press("g");
  await page.keyboard.press("d");
  await expect(page).toHaveURL(new RegExp(`/p/${key}/docs`));
  expect(await page.evaluate(() => (window as { __sameDocument?: boolean }).__sameDocument)).toBe(
    true,
  );

  // Documents (RIZ-110, RIZ-111, RIZ-114): create, write with "/", autosave, reload, version.
  await page.getByRole("tab", { name: /Docs/ }).click();
  await page.getByRole("button", { name: "Buat dokumen" }).first().click();
  await page.getByRole("dialog").getByLabel("Judul").fill("Catatan teknis");
  await page.getByRole("dialog").getByRole("button", { name: "Buat dokumen" }).click();
  await expect(page).toHaveURL(new RegExp(`/p/${key}/docs/[0-9A-Z]+$`));
  const editor = page.getByRole("textbox", { name: "Isi dokumen" });
  await editor.click();
  await page.keyboard.type("/jud");
  await expect(page.getByRole("listbox", { name: "Sisipkan blok" })).toBeVisible();
  await page.keyboard.press("Enter"); // first match: Judul 1
  await page.keyboard.type("Urutan card");
  await expect(editor).toHaveValue("# Urutan card");
  await expect(page.getByRole("status")).toHaveText("Tersimpan", { timeout: 10_000 });
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Isi dokumen" })).toHaveValue("# Urutan card");
  await page.getByRole("button", { name: "Simpan versi" }).click();
  await expect(page.getByText("Versi tersimpan")).toBeVisible();
  await page.getByRole("button", { name: "Riwayat versi" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Riwayat versi" })
      .getByRole("heading", { name: "Urutan card" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // Link the document to a card (RIZ-119) and see it from both sides.
  await page.goto(`/p/${key}/board?card=2`); // a bare number from an older link still opens it
  const cardPanel = page.getByRole("dialog", { name: `Card ${key}-2` });
  await cardPanel.getByRole("button", { name: "Kaitkan dokumen" }).click();
  await page.getByRole("checkbox").last().click();
  await page.keyboard.press("Escape"); // closes the picker
  await expect(cardPanel.getByRole("link", { name: /Catatan teknis/ })).toBeVisible();
  await cardPanel.getByRole("link", { name: /Catatan teknis/ }).click();
  await expect(page.getByRole("heading", { name: "Dipakai di card" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: new RegExp(`${key}-2\\s*Card kedua`) }),
  ).toBeVisible();

  // Isolation: another user's project and document answer like missing ones.
  const [other] = queryLocalD1<{ id: string }>(
    "SELECT d.id FROM document d JOIN project p ON p.id = d.project_id JOIN user u ON u.id = p.user_id WHERE p.key = 'JJK' AND u.email = 'e2e-desktop@jejak.test' LIMIT 1",
  );
  if (!other) throw new Error("seeded document missing");
  await page.goto("/p/JJK/board");
  await expect(page.getByRole("heading", { name: "Project tidak ditemukan" })).toBeVisible();
  await page.goto(`/p/${key}/docs/${other.id}`);
  await expect(page.getByRole("heading", { name: "Dokumen tidak ditemukan" })).toBeVisible();
  const status = await page.evaluate(
    async ([projectKey, id]) =>
      (await fetch(`/api/v1/projects/${projectKey}/documents/${id}`)).status,
    [key, other.id] as const,
  );
  expect(status).toBe(404);

  // Project management from the dashboard (RIZ-94): edit, archive with undo, restore, delete.
  await page.goto("/");
  const active = page.getByRole("list", { name: "Daftar project, urut dari commit terakhir" });
  const actions = (name: string) =>
    page.getByRole("main").getByRole("button", { name: `Aksi untuk ${name}`, exact: true });
  const projectRow = () =>
    queryLocalD1<{ name: string; description: string | null; status: string }>(
      `SELECT p.name, p.description, p.status FROM project p JOIN user u ON u.id = p.user_id WHERE u.email = '${email}'`,
    );

  await actions("Alur Kerja").click();
  await page.getByRole("menuitem", { name: "Ubah project…" }).click();
  const edit = page.getByRole("dialog", { name: "Ubah project" });
  await edit.getByLabel("Nama project").fill("  Alur Kerja Baru ");
  await edit.getByLabel(/Deskripsi/).fill("Uji kelola project");
  await edit.getByRole("button", { name: "Simpan" }).click();
  await expect(edit).toBeHidden();
  await expect(active.getByRole("link")).toContainText("Alur Kerja Baru");
  await expect
    .poll(projectRow)
    .toEqual([{ name: "Alur Kerja Baru", description: "Uji kelola project", status: "active" }]);

  await actions("Alur Kerja Baru").click();
  await page.getByRole("menuitem", { name: "Arsipkan" }).click();
  await expect(page.getByRole("heading", { name: "Belum ada project" })).toBeVisible();
  await page.getByRole("button", { name: "Batalkan" }).click(); // undo from the toast
  await expect(active.getByRole("link")).toContainText("Alur Kerja Baru");
  await expect.poll(() => projectRow()[0]?.status).toBe("active");

  await actions("Alur Kerja Baru").click();
  await page.getByRole("menuitem", { name: "Arsipkan" }).click();
  await expect.poll(() => projectRow()[0]?.status).toBe("archived");
  // Archived means read-only on the server too, not only hidden buttons.
  const patchStatus = await page.evaluate(
    async (projectKey) =>
      (
        await fetch(`/api/v1/projects/${projectKey}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Tidak boleh" }),
        })
      ).status,
    key,
  );
  expect(patchStatus).toBe(409);

  await page.getByRole("link", { name: "Diarsipkan", exact: true }).click();
  const archivedList = page.getByRole("list", { name: "Daftar project yang diarsipkan" });
  await archivedList.getByRole("button", { name: "Pulihkan" }).click();
  await expect(
    page.getByRole("heading", { name: "Tidak ada project yang diarsipkan" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Aktif", exact: true }).click();
  await expect(active.getByRole("link")).toContainText("Alur Kerja Baru");

  await actions("Alur Kerja Baru").click();
  await page.getByRole("menuitem", { name: "Arsipkan" }).click();
  await page.getByRole("link", { name: "Diarsipkan", exact: true }).click();
  await actions("Alur Kerja Baru").click();
  await page.getByRole("menuitem", { name: "Hapus permanen…" }).click();
  const removeProject = page.getByRole("dialog", { name: "Hapus project ini untuk selamanya?" });
  const removeButton = removeProject.getByRole("button", { name: "Hapus permanen" });
  const confirmName = removeProject.getByLabel("Ketik Alur Kerja Baru untuk konfirmasi");
  await expect(removeButton).toBeDisabled();
  await confirmName.fill("Alur Kerja");
  await expect(removeButton).toBeDisabled();
  await confirmName.fill("Alur Kerja Baru");
  await removeButton.click();
  await expect(removeProject).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Tidak ada project yang diarsipkan" }),
  ).toBeVisible();
  expect(projectRow()).toEqual([]);

  // Command palette (RIZ-96): "Project baru" opens the same create dialog.
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Palet perintah" });
  await palette.getByRole("combobox").fill("project baru");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Buat project" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Settings (RIZ-91): rename, then delete the account and everything in it.
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Pengaturan" })).toBeVisible();
  await page.getByLabel("Nama tampilan").fill("  Penguji Alur  ");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Nama tampilan disimpan.")).toBeVisible();
  const [renamed] = queryLocalD1<{ id: string; name: string }>(
    `SELECT id, name FROM user WHERE email = '${email}'`,
  );
  expect(renamed?.name).toBe("Penguji Alur");
  const userId = renamed?.id ?? "";

  await page.getByRole("button", { name: "Hapus akun…" }).click();
  const remove = page.getByRole("dialog", { name: "Hapus akun ini untuk selamanya?" });
  const confirm = remove.getByRole("button", { name: "Hapus akun selamanya" });
  await expect(confirm).toBeDisabled();
  await remove.getByLabel("Email akun").fill("orang-lain@jejak.test");
  await expect(confirm).toBeDisabled();
  await remove.getByLabel("Email akun").fill(email.toUpperCase());
  await confirm.click();
  await expect(page).toHaveURL(/\/login/);
  expect(queryLocalD1(`SELECT id FROM user WHERE email = '${email}'`)).toHaveLength(0);
  // Only this user's rows: older runs may have left other users with the same project key.
  expect(queryLocalD1(`SELECT id FROM project WHERE user_id = '${userId}'`)).toHaveLength(0);
  expect(queryLocalD1(`SELECT id FROM session WHERE user_id = '${userId}'`)).toHaveLength(0);
  expect(queryLocalD1(`SELECT hint FROM user_hint WHERE user_id = '${userId}'`)).toHaveLength(0);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings$/);
});
