import { deleteAccountInputSchema, hintSchema, updateAccountInputSchema } from "@vaaleant/shared";
import { APIError } from "better-auth/api";
import { Hono } from "hono";
import type { AuthedEnv } from "../app-env";
import { z } from "zod";
import { dismissHint, getAccount, renameAccount } from "../data/account";
import { jsonError } from "../errors";
import { limitWrites, requireUser } from "../middleware";
import { validate } from "../validate";

/** Account settings (RIZ-91): the signed-in user's own row only; there is no user id to pass. */
export const accountRoutes = new Hono<AuthedEnv>()
  .use(requireUser)
  .use(limitWrites)
  .get("/", async (c) => {
    const account = await getAccount(c.var.db, c.var.userId);
    if (account === null) return jsonError(c, 404, "not_found", "Account not found.");
    return c.json(account, 200);
  })
  .patch("/", validate("json", updateAccountInputSchema), async (c) => {
    const account = await renameAccount(c.var.db, c.var.userId, c.req.valid("json").name);
    return c.json(account, 200);
  })
  .put("/hints/:hint", validate("param", z.object({ hint: hintSchema })), async (c) => {
    await dismissHint(c.var.db, c.var.userId, c.req.valid("param").hint);
    return c.body(null, 204);
  })
  .post("/delete", validate("json", deleteAccountInputSchema), async (c) => {
    const account = await getAccount(c.var.db, c.var.userId);
    if (account === null) return jsonError(c, 404, "not_found", "Account not found.");
    const typed = c.req.valid("json").email.toLowerCase();
    if (typed !== account.email.toLowerCase()) {
      return jsonError(c, 400, "validation_failed", "Invalid input.", {
        email: ["Email tidak sama dengan email akun kamu."],
      });
    }

    // Better Auth deletes the user only for a session younger than a day (freshAge), runs
    // beforeDelete (R2 files, throttle rows), deletes the row (D1 cascade) and every session.
    let result: { headers: Headers };
    try {
      result = await c.var.getAuth().api.deleteUser({
        headers: c.req.raw.headers,
        body: {},
        returnHeaders: true,
      });
    } catch (error) {
      if (error instanceof APIError && error.body?.code === "SESSION_EXPIRED") {
        return jsonError(
          c,
          403,
          "reauthentication_required",
          "Sign in again to delete your account.",
        );
      }
      throw error;
    }
    for (const cookie of result.headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
    return c.body(null, 204);
  });
