import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";
import { e2eEmail } from "./local-db";
import { signIn } from "./sign-in";

/** Seconds of a CSS time value such as "0.2s" or "1e-05s". */
function seconds(value: string): number {
  return value.endsWith("ms") ? parseFloat(value) / 1000 : parseFloat(value);
}

// One sign-in checks both motion settings: magic-link verification is rate limited per IP.
test("dialogs and panels animate 200ms, and open without animation with prefers-reduced-motion: reduce (RIZ-75)", async ({
  page,
}, testInfo) => {
  await signIn(page, e2eEmail(testInfo.project.name, "design"));
  await expect(page.getByRole("main")).toBeVisible();

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    const expectOpenAnimation = async (element: Locator) => {
      const duration = seconds(
        await element.evaluate((node) => getComputedStyle(node).animationDuration),
      );
      if (reducedMotion === "reduce") {
        expect(duration, reducedMotion).toBeLessThan(0.001);
      } else {
        expect(duration, reducedMotion).toBeCloseTo(0.2, 3);
      }
    };

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog", { name: "Palet perintah" });
    await expect(dialog).toBeVisible();
    await expectOpenAnimation(dialog);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // The side panel: the navigation drawer on a phone-sized viewport.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Buka menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Navigasi utama" });
    await expect(drawer).toBeVisible();
    await expectOpenAnimation(drawer);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  }
});

test("a stored dark theme is applied before the app script runs (no flash, RIZ-76)", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("jejak-theme", "dark");
  });
  // Block the app bundle: whatever theme the page has now was set by theme-init.js in <head>,
  // before first paint, not by React after mounting.
  // Vite adds "?t=…" to the entry once main.tsx has changed during a dev session.
  await page.route(/\/src\/main\.tsx(\?|$)/, (route) => route.abort());
  await page.goto("/login");
  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  expect(await page.locator("#root").innerHTML()).toBe("");
});

test.describe("style guide /design (RIZ-77)", () => {
  test("shows both palettes and the theme toggle switches the whole page", async ({ page }) => {
    await page.goto("/design");
    await expect(page.getByRole("heading", { level: 1, name: "Jejak style guide" })).toBeVisible();

    // Each palette panel shows its own mode, whatever the page theme is.
    const primaryOf = (label: string) =>
      page
        .getByRole("heading", { level: 3, name: label, exact: true })
        .locator("..")
        .evaluate((node) => getComputedStyle(node).getPropertyValue("--primary").trim());

    for (const theme of ["Light", "Dark"] as const) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      await expect(page.getByRole("button", { name: theme, exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      if (theme === "Dark") {
        await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
      } else {
        await expect(page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
      }
      // eslint-disable-next-line no-restricted-syntax -- asserting the approved brand values
      expect(await primaryOf("Light")).toBe("#1d4ed8");
      // eslint-disable-next-line no-restricted-syntax -- asserting the approved brand values
      expect(await primaryOf("Dark")).toBe("#60a5fa");
    }
  });

  test("is not in the production build", async ({ page }) => {
    // The Worker on :8787 serves apps/web/dist, built with `pnpm build` (mode production).
    await page.goto("http://localhost:8787/design");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByText("Jejak style guide")).toHaveCount(0);
  });
});
