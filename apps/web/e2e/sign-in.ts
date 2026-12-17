import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { latestMagicLinkToken } from "./local-db";

/** Most waits for the verification limit: the window is 60 s, so one wait is always enough. */
const VERIFY_ATTEMPTS = 2;

/** Signs in through the real magic-link form and opens the link the way the email would. */
export async function signIn(page: Page, email: string, next = "/"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim link masuk" }).click();
  await expect(page.getByRole("heading", { name: "Cek email kamu" })).toBeVisible();
  const token = latestMagicLinkToken(email);
  const verify = `/api/auth/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(next)}&errorCallbackURL=%2Flogin`;
  for (let attempt = 1; ; attempt += 1) {
    const response = await page.goto(verify);
    if (response?.status() !== 429 || attempt === VERIFY_ATTEMPTS) return;
    // Verification is limited to 10 a minute per IP and every spec signs in from the same one.
    // A limited request does not use the link, so wait as the server asks and open it again.
    const seconds = Number(response.headers()["retry-after"] ?? "60");
    const wait = (Number.isFinite(seconds) ? seconds : 60) * 1000 + 1000;
    test.info().setTimeout(test.info().timeout + wait);
    await page.waitForTimeout(wait);
  }
}
