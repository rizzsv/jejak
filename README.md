# Jejak

Jejak is a personal project-management app by Vaaleant. Each project gets a kanban board, its
documents (PRD, ERD, notes), and a timeline of "progress commits", so you can pick a project back
up after weeks away.

**Status:** foundation only. Repo tooling, D1 schema, auth (magic link + GitHub OAuth), one
protected API resource (projects), and the app shell are in place. Board, documents and progress
commits are built in the next sessions, in that order: progress commit, then kanban, then documents.
See [docs/PLAN.md](docs/PLAN.md) and [DECISIONS.md](DECISIONS.md).

## Stack

| Layer   | Choice                                                                                    |
| ------- | ----------------------------------------------------------------------------------------- |
| Runtime | One Cloudflare Worker: static SPA (Workers Static Assets) and the API under `/api/*`      |
| API     | Hono 4 with Zod validation, typed RPC client shared with the web app                      |
| Auth    | Better Auth: magic link (Resend) and GitHub OAuth, cookie sessions                        |
| Data    | Cloudflare D1 (SQLite) with Drizzle ORM and drizzle-kit migrations; R2 bound for files    |
| Web     | React 19, Vite 8, TanStack Router + Query, Tailwind CSS 4, Radix primitives, cmdk, Lucide |
| Tooling | pnpm workspaces, Turborepo, TypeScript 6 strict, ESLint 9, Prettier, Vitest, husky        |

```
apps/api        Worker entry, Hono routes, auth, data access (src/data), integration tests
apps/web        React SPA (src/routes = file-based routes, src/strings.ts = all UI copy)
packages/db     Drizzle schema, SQL migrations, seed script
packages/shared Zod schemas and types shared by API and web
packages/config Shared tsconfig and ESLint config
```

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -->|"GET /, /p/*, assets"| SA[Worker<br/>Static Assets<br/>apps/web/dist]
  B -->|"/api/v1/*"| API[Worker<br/>Hono API]
  B -->|"/api/auth/*"| AUTH[Worker<br/>Better Auth]
  API --> D1[(D1<br/>SQLite)]
  AUTH --> D1
  API --> R2[(R2<br/>files)]
  AUTH -.->|magic link| RS[Resend]
  AUTH -.->|OAuth| GH[GitHub]
```

One Worker, one origin: static assets are served first, `/api/*` runs the Worker code. In
development Vite (:5173) proxies `/api` to `wrangler dev` (:8787). Why: `docs/adr`.

Design system, flows and UX states: [`docs/design`](docs/design/DESIGN_SYSTEM.md); the live style
guide is at `/design` in development and preview (not in production builds). Contribution
rules and the anti AI slop checklist: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Requirements

- Node.js 22 (see `.nvmrc`; `engines` allows `>=22.20 <23`)
- pnpm 10 through Corepack: `corepack enable` once, then `pnpm` uses the version pinned in
  `package.json`

## Local setup

```sh
corepack enable
pnpm install

# Local secrets for `wrangler dev` (git-ignored)
cp apps/api/.dev.vars.example apps/api/.dev.vars
# Set BETTER_AUTH_SECRET to a random value of at least 32 characters, e.g.:
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# GitHub and Resend values are optional locally (see below).

pnpm db:migrate:local                         # apply migrations to the local D1 (Miniflare)
pnpm db:seed --email you@example.com          # 3 demo projects, 28 cards, 3 docs, 10 commits
pnpm build                                    # once: the Worker serves apps/web/dist
pnpm dev                                      # wrangler dev on :8787 and Vite on :5173
```

Open http://localhost:5173. Vite forwards `/api` to `wrangler dev`, so the browser only ever sees
one origin, the same as in production.

**Signing in locally.** Enter the seeded email. Without `RESEND_API_KEY`, no email is sent: the
magic link is printed in the `wrangler dev` output as a `mail.magic_link.dev_outbox` log line.
Open that URL in the browser. This fallback exists only when `ENVIRONMENT` is `development` or
`test`; preview and production refuse to start without Resend.

**GitHub login locally** needs your own OAuth app (github.com/settings/developers, "New OAuth
App") with homepage `http://localhost:5173` and callback
`http://localhost:5173/api/auth/callback/github`. Put the id and secret in `apps/api/.dev.vars`.
Without them the GitHub button tells you it is not configured.

**Windows note.** If your pnpm install path contains a space, `pnpm --filter …` from a script fails
with "'C:\…\Author' is not recognized". The root scripts therefore use `pnpm -C <dir>`, which works
everywhere.

## Scripts

| Command                        | What it does                                                           |
| ------------------------------ | ---------------------------------------------------------------------- |
| `pnpm dev`                     | API (`wrangler dev`, :8787) and web (Vite, :5173) together             |
| `pnpm build`                   | Web build, API type declarations, Worker bundle (`wrangler --dry-run`) |
| `pnpm typecheck`               | `tsc --noEmit` in every package                                        |
| `pnpm lint`                    | ESLint (type-aware) in every package                                   |
| `pnpm test`                    | Vitest in every package (API tests run inside workerd with real D1)    |
| `pnpm e2e`                     | Playwright end-to-end tests (see Tests)                                |
| `pnpm test:coverage`           | Tests with istanbul coverage per package (`coverage/`), no threshold   |
| `pnpm format` / `format:check` | Prettier                                                               |
| `pnpm db:generate`             | Generate a new SQL migration from the Drizzle schema                   |
| `pnpm db:migrate:local`        | Apply migrations to the local D1                                       |
| `pnpm db:seed --email <e>`     | Reset and seed demo data for that user in the local D1                 |

Commits follow Conventional Commits (`feat(api): …`), enforced by commitlint. The pre-commit hook
runs ESLint and Prettier on staged files.

## Tests

- `apps/api/test`: integration tests run in the Workers runtime (`@cloudflare/vitest-plugin`)
  against a real D1 with the real migrations. They sign in through the real magic-link flow and
  cover: session cookie flags, single-use and 15-minute links, per-email and per-IP rate limits
  with `Retry-After`, CSRF origin check, 404 (not 403) for another user's project, pagination,
  validation errors, config validation, security headers, cascades, CHECK constraints, index use,
  project edit, archive, restore and delete (with its R2 files), sort cursors and dismissed hints,
  and the board (`kanban.test.ts`): column add, rename, reorder and delete (atomic, never the last
  column, also with two deletes at once), card lookup by ID, labels, rows written per move and
  card history.
- `packages/shared`, `packages/db`: unit tests for schemas and id generation.
- `apps/web`: unit tests for the magic-link form, safe redirect paths, date formatting, the
  keyboard shortcut matcher, the command registry, board ordering and the board filters
  (including 500 cards under 50 ms).
- `apps/web/e2e`: Playwright against the real local stack (`wrangler dev` + Vite), desktop
  Chromium and mobile WebKit (iPhone 13). Covers the guarded-route redirect, magic-link sign-in
  back to the requested page, single-use links, the not-found project page, the dashboard list, its
  sort, archived view and keyboard navigation, project edit, archive, restore and delete, shortcuts,
  first-run hints, reduced motion, the theme script, the `/design` page and the board
  (`board.spec.ts`: columns, quick create, mouse and keyboard drag with rollback, filters in the
  URL, card IDs, the panel with J/K and history, 200 cards in one column, phone column tabs, and
  long-press drag through Chromium touch events). Global setup
  migrates and seeds the local D1 for the test users and clears the auth rate-limit tables; the
  test reads the magic-link token from the local D1 instead of email. Magic-link verification is
  rate limited (10 per minute per IP) in every environment, so each spec signs in once.

  ```sh
  pnpm -C apps/web exec playwright install chromium webkit   # once
  pnpm build                                                 # once: the Worker serves apps/web/dist
  pnpm e2e
  ```

  Locally it reuses servers already running on :8787 and :5173. **It resets the seeded demo data
  of the e2e users only** (`e2e-*@jejak.test`).

CI (`.github/workflows/ci.yml`) runs format check, typecheck, lint, tests with coverage and build on
every pull request and push to `main`, and Playwright as a separate job. The coverage table is in
the job summary and the reports are a downloadable artifact.

Test data factories (`insertUser`, `insertProject`, `insertColumn`, `insertCard`) live in
`apps/api/test/helpers.ts`.

## Configuration

Non-secret settings are `vars` in `apps/api/wrangler.jsonc`; secrets come from `.dev.vars` locally
and `wrangler secret put` in Cloudflare. Everything is validated with Zod on each request
(`apps/api/src/config.ts`); an invalid config answers 500 and logs `config.invalid` without values.

| Name                   | Kind   | Required            | Notes                                            |
| ---------------------- | ------ | ------------------- | ------------------------------------------------ |
| `ENVIRONMENT`          | var    | yes                 | `development`, `test`, `preview`, `production`   |
| `BETTER_AUTH_URL`      | var    | yes                 | Public origin of the app; https outside dev/test |
| `MAIL_FROM`            | var    | yes                 | `Name <address>` on a domain verified in Resend  |
| `BUILD_VERSION`        | var    | yes                 | Shown in the user menu and `/api/v1/health`      |
| `BETTER_AUTH_SECRET`   | secret | yes                 | 32+ random characters                            |
| `GITHUB_CLIENT_ID`     | secret | production          | Set together with the secret; optional elsewhere |
| `GITHUB_CLIENT_SECRET` | secret | production          |                                                  |
| `GOOGLE_CLIENT_ID`     | secret | production          | Set together with the secret; optional elsewhere |
| `GOOGLE_CLIENT_SECRET` | secret | production          |                                                  |
| `RESEND_API_KEY`       | secret | preview, production |                                                  |

The web app has one optional dev-only setting, `API_DEV_ORIGIN` (see `apps/web/.env.example`).

## Database migrations

- Change the schema in `packages/db/src/schema`, then `pnpm db:generate` and commit the SQL.
- A migration is never edited after it is merged. Fix forward with a new migration.
- `src/schema/auth.ts` is generated by the Better Auth CLI (`pnpm -C apps/api auth:schema`); do not
  hand-edit it.

## Deploy (not done yet)

Nothing has been deployed and no Cloudflare resource for Jejak exists yet. Environments, private
R2 storage, pull request previews, the one-time owner setup, API token permissions and free-tier
limits are in [`docs/ops/CLOUDFLARE.md`](docs/ops/CLOUDFLARE.md). In short:

- Each pull request can get a Cloudflare Worker Preview at
  `https://pr-<n>-jejak-preview.<subdomain>.workers.dev` (`.github/workflows/preview.yml`). It is
  off until the owner finishes the setup and sets `PREVIEWS_ENABLED=true`.
- CI never creates Cloudflare resources; the owner creates D1 and R2 once, by name.
- Production deploys are manual and need the owner's approval: `pnpm -C apps/api deploy:production`
  and `pnpm db:migrate:production`, after a domain is chosen for `BETTER_AUTH_URL` and
  `MAIL_FROM`.
