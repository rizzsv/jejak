import { E2E_USERS, SEEDED_SCOPES, pnpm, queryLocalD1 } from "./local-db";

/**
 * Prepares the local D1 only: apply migrations, reseed the e2e users and SEEDED_SCOPES (3 projects each), and reset
 * the local auth rate-limit counters so repeated local runs do not hit 429. Never touches remote.
 */
export default function globalSetup() {
  pnpm(["db:migrate:local"]);
  for (const email of Object.values(E2E_USERS)) {
    pnpm(["db:seed", "--email", email, "--name", "E2E"]);
    for (const scope of SEEDED_SCOPES) {
      pnpm(["db:seed", "--email", email.replace("@", `+${scope}@`), "--name", "E2E"]);
    }
  }
  // The workflow spec creates its own project; start every run from a user with none.
  queryLocalD1(
    "DELETE FROM user WHERE email LIKE 'e2e-%+workflow-%@jejak.test'; DELETE FROM auth_throttle; DELETE FROM rate_limit;",
  );
}
