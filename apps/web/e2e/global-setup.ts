import { E2E_USERS, pnpm, queryLocalD1 } from "./local-db";

/**
 * Prepares the local D1 only: apply migrations, reseed the e2e users (3 projects each), and reset
 * the local auth rate-limit counters so repeated local runs do not hit 429. Never touches remote.
 */
export default function globalSetup() {
  pnpm(["db:migrate:local"]);
  for (const email of Object.values(E2E_USERS)) {
    pnpm(["db:seed", "--email", email, "--name", "E2E"]);
  }
  queryLocalD1("DELETE FROM auth_throttle; DELETE FROM rate_limit;");
}
