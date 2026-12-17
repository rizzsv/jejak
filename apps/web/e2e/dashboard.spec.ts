import { expect, test } from "@playwright/test";
import { e2eEmail } from "./local-db";
import { signIn } from "./sign-in";

/*
 * Dashboard (RIZ-95, RIZ-94) against the seeded projects: JJK committed 1 day ago, WTK 20 days ago and
 * PRT archived. One sign-in for the whole check: magic-link verification is rate limited per IP.
 */
test("lists active projects by last commit, marks the one left alone and works by keyboard", async ({
  page,
}, testInfo) => {
  await signIn(page, e2eEmail(testInfo.project.name, "dashboard"));
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Project" })).toBeVisible();

  const rows = page.getByRole("list", { name: /Daftar project/ }).getByRole("link");
  await expect(rows).toHaveCount(2); // the archived project is not listed
  await expect(rows.nth(0)).toContainText("Jejak");
  await expect(rows.nth(0)).toContainText("Commit kemarin");
  await expect(rows.nth(0)).not.toContainText("Lama tidak disentuh");
  await expect(rows.nth(1)).toContainText("War Tiket & Flash Sale");
  await expect(rows.nth(1)).toContainText("Lama tidak disentuh");
  await expect(rows.nth(1)).toContainText("Commit 20 hari yang lalu");
  // Full date as a tooltip on the relative one.
  await expect(rows.nth(0).locator("time")).toHaveAttribute("title", /20\d\d/);
  // Cards in the In progress column, counted in the list query (RIZ-95).
  await expect(rows.nth(0)).toContainText("2 in progress");
  await expect(rows.nth(1)).toContainText("1 in progress");

  // Keyboard: arrow keys move between rows and Enter opens the board. Only one row is in the tab order (roving tabindex).
  await expect(rows.nth(0)).toHaveAttribute("tabindex", "0");
  await expect(rows.nth(1)).toHaveAttribute("tabindex", "-1");

  await rows.nth(0).focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await expect(rows.nth(1)).toHaveAttribute("tabindex", "0");
  await page.keyboard.press("ArrowDown"); // stays on the last row
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(rows.nth(0)).toBeFocused();
  await page.keyboard.press("End");
  await expect(rows.nth(1)).toBeFocused();

  // Sort by name, kept in the URL; then the archived projects with restore and delete.
  await page.getByRole("combobox", { name: "Urutkan" }).click();
  await page.getByRole("option", { name: "Nama" }).click();
  await expect(page).toHaveURL(/sort=name/);
  const byName = page.getByRole("list", { name: "Daftar project, urut nama" }).getByRole("link");
  await expect(byName).toHaveCount(2);
  await expect(byName.nth(0)).toContainText("Jejak");
  await expect(byName.nth(1)).toContainText("War Tiket & Flash Sale");

  await page.getByRole("link", { name: "Diarsipkan", exact: true }).click();
  await expect(page).toHaveURL(/view=archived/);
  const archived = page.getByRole("list", { name: "Daftar project yang diarsipkan" });
  await expect(archived.getByRole("link")).toHaveCount(1);
  await expect(archived.getByRole("link")).toContainText("Situs Portofolio");
  await expect(archived.getByRole("link")).toContainText("Diarsipkan");
  await expect(archived.getByRole("button", { name: "Pulihkan" })).toBeVisible();
  await expect(archived.getByRole("button", { name: "Aksi untuk Situs Portofolio" })).toBeVisible();

  await page.getByRole("link", { name: "Aktif", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await rows.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/p\/WTK\/board$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "War Tiket & Flash Sale" }),
  ).toBeVisible();

  // Switch project in three keystrokes (RIZ-96): Ctrl/Cmd+K, one letter, Enter. Inside a project
  // its own commands are listed first, but not ahead of a matching project once you type.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog", { name: "Palet perintah" })).toBeVisible();
  await page.keyboard.type("j");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/p\/JJK\/board$/);
  await expect(page.getByRole("heading", { level: 1, name: "Jejak" })).toBeVisible();
});
