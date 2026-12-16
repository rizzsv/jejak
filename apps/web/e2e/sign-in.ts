import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { latestMagicLinkToken } from "./local-db";

/** Signs in through the real magic-link form and opens the link the way the email would. */
export async function signIn(page: Page, email: string, next = "/"): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim link masuk" }).click();
  await expect(page.getByRole("heading", { name: "Cek email kamu" })).toBeVisible();
  const token = latestMagicLinkToken(email);
  await page.goto(
    `/api/auth/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(next)}&errorCallbackURL=%2Flogin`,
  );
}
