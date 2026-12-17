import { expect, test } from "@playwright/test";
import { e2eEmail, latestMagicLinkToken } from "./local-db";

/*
 * One test, one sign-in: magic-link verification is rate limited per IP, and every spec file
 * shares that budget. The not-found check runs in the same signed-in session.
 */
test("magic-link login returns to the requested page, shows the user's projects and hides others", async ({
  page,
}, testInfo) => {
  const email = e2eEmail(testInfo.project.name);

  // Guarded route sends a signed-out user to /login and remembers where they were going.
  await page.goto("/p/WTK/docs");
  await expect(page).toHaveURL(/\/login\?next=%2Fp%2FWTK%2Fdocs$/);
  await expect(page.getByRole("heading", { name: "Masuk ke Jejak" })).toBeVisible();

  // Client-side validation before anything is sent.
  const emailInput = page.getByLabel("Email");
  await emailInput.fill("bukan-email");
  await page.getByRole("button", { name: "Kirim link masuk" }).click();
  await expect(page.getByRole("alert")).toHaveText(/Format email belum benar/);

  await emailInput.fill(email);
  await page.getByRole("button", { name: "Kirim link masuk" }).click();
  await expect(page.getByRole("heading", { name: "Cek email kamu" })).toBeVisible();

  // Open the link the way the email would.
  const token = latestMagicLinkToken(email);
  const verify = `/api/auth/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent("/p/WTK/docs")}&errorCallbackURL=%2Flogin`;
  await page.goto(verify);

  await expect(page).toHaveURL(/\/p\/WTK\/docs$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "War Tiket & Flash Sale" }),
  ).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Jenis dokumen" })).toBeVisible();

  // A project that does not exist or is not yours shows the same not-found state.
  await page.goto("/p/ZZZ/board");
  await expect(page.getByRole("heading", { name: "Project tidak ditemukan" })).toBeVisible();

  // The same link cannot be used twice.
  await page.context().clearCookies();
  await page.goto(verify);
  await expect(page).toHaveURL(/\/login\?error=/);
  await expect(page.getByRole("alert")).toHaveText(/sudah kedaluwarsa atau sudah dipakai/);
});
