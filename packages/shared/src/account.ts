import { z } from "zod";

/** Account settings (RIZ-91). The email is never changed here; it is the sign-in identity. */
export const accountNameSchema = z
  .string()
  .trim()
  .min(1, "Isi nama tampilan.")
  .max(80, "Nama tampilan paling panjang 80 karakter.");

export const updateAccountInputSchema = z.object({ name: accountNameSchema });
export type UpdateAccountInput = z.infer<typeof updateAccountInputSchema>;

/** Deleting the account needs the account's email typed out, so it cannot happen by a misclick. */
export const deleteAccountInputSchema = z.object({
  email: z.string().trim().min(1, "Ketik email akun kamu untuk konfirmasi.").max(320),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountInputSchema>;

/**
 * One-line first-run hints (RIZ-98). Once closed they stay closed for this user on every device,
 * so the dismissal is stored on the server, not in the browser.
 */
export const HINTS = ["commit-progress"] as const;
export const hintSchema = z.enum(HINTS);
export type Hint = z.infer<typeof hintSchema>;

export const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  image: z.string().nullable(),
  dismissedHints: z.array(hintSchema),
});
export type Account = z.infer<typeof accountSchema>;
