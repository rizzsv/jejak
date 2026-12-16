import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const apiDir = path.join(repoRoot, "apps/api");

/** One dedicated, seeded user per Playwright project so parallel runs never share a link. */
export const E2E_USERS = {
  "desktop-chromium": "e2e-desktop@jejak.test",
  "mobile-webkit": "e2e-mobile@jejak.test",
} as const;

/**
 * The e2e user for a Playwright project. Spec files that run in parallel pass their own `scope`
 * (plus-addressed, e.g. e2e-desktop+design@jejak.test) so they never read each other's links.
 * The unscoped users and the SEEDED_SCOPES below get the demo projects; other scopes have none.
 */
export function e2eEmail(projectName: string, scope?: string): string {
  const email = (E2E_USERS as Record<string, string | undefined>)[projectName];
  if (!email) throw new Error(`No e2e user for Playwright project "${projectName}".`);
  return scope ? email.replace("@", `+${scope}@`) : email;
}

/** Scoped users that also get the demo projects, for specs that read them in parallel. */
export const SEEDED_SCOPES = ["dashboard"] as const;

/** Runs a pnpm script; `shell` is needed on Windows where pnpm is a .cmd shim. */
export function pnpm(args: string[], cwd: string = repoRoot): string {
  return execFileSync("pnpm", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** SQL against the local D1 that `wrangler dev` uses (apps/api/.wrangler/state). Local only. */
export function queryLocalD1<Row>(sql: string): Row[] {
  // A file avoids shell quoting differences between Windows (cmd) and Linux CI.
  const dir = mkdtempSync(path.join(tmpdir(), "jejak-e2e-"));
  const file = path.join(dir, "query.sql");
  writeFileSync(file, sql);
  try {
    const output = pnpm(
      ["exec", "wrangler", "d1", "execute", "DB", "--local", "--json", "--file", file],
      apiDir,
    );
    const parsed = JSON.parse(output.slice(output.indexOf("["))) as { results?: Row[] }[];
    return parsed.at(-1)?.results ?? [];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The newest magic-link token for an email. Better Auth stores `magic-link:<token>` as the
 * verification identifier and the email inside the JSON value; the app never exposes it.
 */
const MAGIC_LINK_PREFIX = "magic-link:";

export function latestMagicLinkToken(email: string): string {
  const rows = queryLocalD1<{ identifier: string }>(
    `SELECT identifier FROM verification WHERE value LIKE '%${email}%' ORDER BY created_at DESC LIMIT 1`,
  );
  const identifier = rows[0]?.identifier;
  if (!identifier?.startsWith(MAGIC_LINK_PREFIX)) {
    throw new Error(`No magic link found for ${email}.`);
  }
  return identifier.slice(MAGIC_LINK_PREFIX.length);
}
