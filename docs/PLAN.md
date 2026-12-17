# Jejak: Phase 2 plan (session 1: foundation)

Status: waiting for approval. Scope comes from the user's Phase 1 answers: foundation only. Progress commit, kanban and documents come in later sessions, in that order.

## 1. Stack

Versions below were checked with `npm view` on 2026-12-16 and get pinned exactly in package.json.

| Part            | Choice                                                                         | Version                                         | Reason                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime         | Node                                                                           | 22.23.5 (installed)                             | Already installed                                                                                                                                                          |
| Package manager | pnpm via corepack                                                              | 10.x/latest from corepack                       | Linear stack; no global install                                                                                                                                            |
| Monorepo        | Turborepo                                                                      | 2.11.15                                         | Linear stack; cached typecheck/lint/test across packages                                                                                                                   |
| Language        | TypeScript, strict                                                             | **6.0.3** (not 7.0.2)                           | typescript-eslint 8.76.0 supports only `typescript >=4.8.4 <6.1.0`                                                                                                         |
| Lint / format   | ESLint + typescript-eslint + react-hooks, Prettier                             | 10.17.0 / 8.76.0 / 7.1.1, 3.10.3                | Project requirement                                                                                                                                                        |
| API             | Hono on Cloudflare Workers                                                     | **4.13.27** (not 5.0.3)                         | I know the Hono 4 API for certain; I have not verified Hono 5's breaking changes                                                                                           |
| Validation      | Zod + @hono/zod-validator                                                      | 4.6.7 / 0.9.1                                   | Validation at the boundary; better-auth already depends on zod ^4.6.6                                                                                                      |
| DB              | Cloudflare D1 + Drizzle ORM + drizzle-kit                                      | 0.45.4 / 0.31.11                                | PRD; within better-auth's peer range                                                                                                                                       |
| Auth            | Better Auth (Drizzle adapter, sqlite provider) + magicLink plugin              | 1.7.30                                          | PRD/Linear; GitHub OAuth + magic link                                                                                                                                      |
| Email           | Resend REST API via `fetch`                                                    | none (no SDK)                                   | One POST request does not justify a dependency                                                                                                                             |
| Worker tooling  | wrangler                                                                       | 4.173.1                                         | Dev, D1 migrations, deploy config                                                                                                                                          |
| Frontend        | React + Vite + TanStack Router (file routes, auto code split) + TanStack Query | 19.3.1 / 8.4.4 / 1.171.0 / 5.108.7              | RIZ-50 recommendation; shadcn/ui is React-only                                                                                                                             |
| Styling         | Tailwind CSS v4 (`@tailwindcss/vite`) + shadcn/ui (Radix) + Lucide             | 4.3.5 / shadcn CLI 4.24.1 / lucide-react 1.93.0 | PRD design system                                                                                                                                                          |
| Command palette | cmdk (through the shadcn `command` component)                                  | 1.1.1                                           | PRD Cmd/Ctrl+K                                                                                                                                                             |
| Fonts           | @fontsource-variable/inter, @fontsource-variable/jetbrains-mono                | 5.3.2 / 5.3.1                                   | Self-hosted, `font-display: swap`, unicode-range subsets                                                                                                                   |
| Tests           | Vitest + @cloudflare/vitest-plugin (runs tests inside workerd)                 | **5.1.2** / 1.11.3                              | Current Cloudflare docs use `cloudflareTest()` from `@cloudflare/vitest-plugin`, peer `vitest ^4.1 \|\| ^5`; the older `vitest-pool-workers` package is capped at vitest 4 |

### Architecture change from Linear (RIZ-62, RIZ-69)

**A single Worker serves both the SPA and `/api/*`**, using Workers static assets: `assets.directory = ../web/dist`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`. Linear planned Pages + a separate Worker.
Why: `*.pages.dev` and `*.workers.dev` are different sites, so a SameSite session cookie would not travel between them. With one origin there is no CORS, the cookie is `SameSite=Lax; Secure; HttpOnly`, and Origin checks are enough for CSRF. Asset requests that skip the Worker do not count as Worker invocations.
In dev, the Vite dev server (5173) proxies `/api` to `wrangler dev` (8787), so the browser still sees one origin.

### Things I checked in docs and things still unverified

- Verified (Better Auth docs): `magicLink` from `better-auth/plugins`, `sendMagicLink({ email, token, url, metadata }, ctx)`, default expiry 300 s; `magicLinkClient` from `better-auth/client/plugins`; `rateLimit` takes `{ enabled, window, max, customRules, storage: "database" }` and returns 429 with `X-Retry-After`; rate limiting is off in dev unless `enabled: true`; `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]` on Workers; Node compat is on by default from compatibility date 2026-08-04.
- Verified (Cloudflare docs): SPA asset routing keys; `cloudflareTest` plugin, `env` and `exports` from `cloudflare:workers`.
- **To verify during build, before I depend on them:** applying D1 migrations inside the vitest plugin (Recipes page); `_headers` file support in Workers static assets (fallback: set headers in the Worker with `run_worker_first: true`); the exact Better Auth core table columns (I will generate them with the Better Auth CLI, not type them from memory); `getPlatformProxy` from wrangler for the local seed script.

## 2. Folder tree (this session only)

```
jejak/
├─ apps/
│  ├─ api/                         Worker: Hono API + serves web/dist
│  │  ├─ src/
│  │  │  ├─ index.ts               Worker entry, wires real deps into createApp
│  │  │  ├─ app.ts                 createApp(deps): middleware + routes, exports AppType for the RPC client
│  │  │  ├─ env.ts                 Zod schema for bindings/vars, parsed once per isolate
│  │  │  ├─ auth.ts                createAuth(env, mailer): Better Auth config
│  │  │  ├─ mailer.ts              Mailer type, resendMailer, devLogMailer
│  │  │  ├─ log.ts                 Structured JSON logger; the only module allowed to use console
│  │  │  ├─ errors.ts              Error codes, JSON error shape, onError/notFound handlers
│  │  │  ├─ require-session.ts     Middleware: session or 401
│  │  │  └─ routes/projects.ts     GET /api/projects, GET /api/projects/:key
│  │  ├─ test/                     Integration tests (workerd) + env unit test
│  │  ├─ wrangler.jsonc            D1 binding, assets, vars, env.preview / env.production
│  │  ├─ vitest.config.ts
│  │  └─ .dev.vars.example
│  └─ web/                         Vite React SPA
│     ├─ public/                   _headers, theme-init.js
│     ├─ src/
│     │  ├─ main.tsx
│     │  ├─ styles/tokens.css      All design tokens, light + dark
│     │  ├─ styles/app.css         Tailwind @theme mapping onto the tokens
│     │  ├─ strings.ts             All UI copy (id-ID)
│     │  ├─ lib/api.ts             hc<AppType> client + API error parsing
│     │  ├─ lib/auth-client.ts     better-auth/react client + magicLinkClient
│     │  ├─ lib/format-date.ts     Intl.DateTimeFormat("id-ID")
│     │  ├─ theme.tsx              Theme provider (light/dark/system)
│     │  ├─ components/ui/         shadcn-generated components
│     │  ├─ components/            app-sidebar, command-menu, theme-menu, empty-state, query-error
│     │  └─ routes/                __root, login, _app (guard + shell), _app/index,
│     │                            _app/p/$projectKey (tabs), …/board, …/docs, …/progress
│     ├─ vite.config.ts            Zod-validated API_DEV_ORIGIN, /api proxy
│     ├─ components.json
│     └─ .env.example
├─ packages/
│  └─ db/
│     ├─ src/schema.ts             All tables (auth + product)
│     ├─ src/seed.ts               Local seed through getPlatformProxy + Drizzle
│     ├─ migrations/0000_init.sql  Generated by drizzle-kit
│     └─ drizzle.config.ts
├─ docs/  DECISIONS.md  README.md
├─ eslint.config.js  .prettierrc  tsconfig.base.json  turbo.json
└─ pnpm-workspace.yaml  package.json  .gitignore  .nvmrc
```

Not created this session: `packages/shared` (RIZ-64). There is no shared code yet: the web client gets its types from `AppType` through Hono RPC. It gets created when the first form schema is shared (progress commit).

## 3. Data model (D1 / SQLite, Drizzle)

Conventions: `id` is text (`crypto.randomUUID()`); timestamps are `integer` with Drizzle `mode: "timestamp_ms"`; enums are text with a CHECK constraint; identifiers in code are English (PRD field names are mapped below).

**Better Auth tables** (generated by the CLI): `user` (id, name, email unique, email_verified, image, created_at, updated_at; this is the PRD's User with nama → name and avatar → image), `session`, `account`, `verification`, `rate_limit`.

| Table            | Columns                                                                                                                                                                                                                      | Relations / constraints                                                                      | Indexes                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| project          | id, user_id, key (2-5 chars A-Z0-9, starts with a letter), name, description null, color (tag token name), status `active\|archived`, next_card_number int default 1, last_commit_at null, created_at, updated_at            | user_id → user ON DELETE CASCADE                                                             | UNIQUE(user_id, key); (user_id, status, last_commit_at)                      |
| board_column     | id, project_id, name, position real, created_at                                                                                                                                                                              | → project CASCADE                                                                            | (project_id, position)                                                       |
| card             | id, project_id, column_id, number int, title, description (markdown) null, priority `none\|low\|medium\|high\|urgent` default none, due_date text (YYYY-MM-DD) null, position real, archived_at null, created_at, updated_at | → project CASCADE; column_id → board_column RESTRICT (a column with cards cannot be deleted) | UNIQUE(project_id, number); (column_id, position); (project_id, archived_at) |
| label            | id, project_id, name, color (tag token name)                                                                                                                                                                                 | → project CASCADE                                                                            | UNIQUE(project_id, name)                                                     |
| card_label       | card_id, label_id                                                                                                                                                                                                            | PK(card_id, label_id); both CASCADE                                                          | (label_id)                                                                   |
| checklist_item   | id, card_id, text, done bool default false, position real                                                                                                                                                                    | → card CASCADE                                                                               | (card_id, position)                                                          |
| document         | id, project_id, type `prd\|erd\|doc`, title, format `markdown\|mermaid\|dbml\|image`, content text default '', image_key null (future R2 object key), created_at, updated_at                                                 | → project CASCADE                                                                            | (project_id, type, updated_at)                                               |
| document_version | id, document_id, author_id null, format, content, created_at                                                                                                                                                                 | → document CASCADE; author_id → user SET NULL                                                | (document_id, created_at)                                                    |
| card_document    | card_id, document_id                                                                                                                                                                                                         | PK(card_id, document_id); both CASCADE                                                       | (document_id)                                                                |
| progress_commit  | id, project_id, card_id null, done (selesai), last_position (posisi_terakhir), next_step (langkah_berikutnya), blocker null, created_at                                                                                      | → project CASCADE; card_id → card SET NULL                                                   | (project_id, created_at)                                                     |

Short card ID (e.g. `WEB-12`) = `project.key` + `card.number`. The number is allocated atomically in one statement (`UPDATE project SET next_card_number = next_card_number + 1 … RETURNING`). That code is written in the kanban session; this session only creates the columns and constraints.

**Seed** (`pnpm db:seed --email <your email>`, local only): it creates a user with your email (log in with magic link using that email and the seed data is yours) and two projects drafted from your real Linear workspace: `JJK` "Jejak" and `WTK` "War Tiket & Flash Sale". Each gets the 5 default columns, about 6 cards with labels and checklist items, one PRD, one ERD (Mermaid), and 2-3 progress commits. All of it goes through Drizzle (parameterized queries).

## 4. Routes / API (this session)

Error shape for every non-auth route: `{ "error": { "code": "UNAUTHENTICATED" | "NOT_FOUND" | "INVALID_INPUT" | "RATE_LIMITED" | "INTERNAL", "message": string } }`. Stack traces are never sent; details go to the log. The web app maps `code` to Indonesian text in `strings.ts`.

| Method    | Path               | Auth                | Input                                                                                             | Output                                                                                                                     | Errors                                                     |
| --------- | ------------------ | ------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| GET, POST | /api/auth/*        | Better Auth         | Better Auth (sign-in/social github, sign-in/magic-link, magic-link/verify, get-session, sign-out) | Better Auth                                                                                                                | 429 from rate limit; Origin checked against trustedOrigins |
| GET       | /api/projects      | session             | query `status?=active\|archived` (default active), `limit?` 1-50 (default 20), `cursor?` (opaque) | `{ items: ProjectSummary[], nextCursor: string \| null }`, ordered by last_commit_at desc nulls last, then created_at desc | 400 INVALID_INPUT, 401                                     |
| GET       | /api/projects/:key | session + ownership | `key` matches `^[A-Z][A-Z0-9]{1,4}$`                                                              | `Project` (id, key, name, description, color, status, lastCommitAt, createdAt)                                             | 400, 401, 404 (missing **or owned by someone else**)       |

Ownership: every query filters on `project.user_id = session.user.id` inside the same WHERE clause. Another user's project returns **404, not 403**, so the API does not reveal that a key exists. The "forbidden" test case asserts that 404.

Rate limits (Better Auth, `storage: "database"`, `enabled: true` in every environment): global 100 requests / 10 s per IP; `/sign-in/magic-link` 3 / 60 s; `/sign-in/social` 10 / 60 s; `/magic-link/verify` 10 / 60 s. The IP comes from `cf-connecting-ip`.

Security: Hono `secureHeaders` on Worker responses and a `_headers` file for assets. CSP is `default-src 'self'; img-src 'self' data: https://avatars.githubusercontent.com https://lh3.googleusercontent.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. The theme script is a separate file, so CSP needs no `unsafe-inline` for scripts. Hono `csrf()` (Origin check) runs on non-GET `/api/*` routes; none exist yet, but it is wired in now. API JSON responses use `Cache-Control: no-store`.

### Routes added in Phase 2

All under `/api/v1/projects/:key` (session required). `projectScope` loads the project with
`user_id = session.user.id`: another user's project is **404**, a write to an archived project is
**409 `conflict`**. Child ids (commits, labels, documents, versions, checklist items) are always
looked up inside that project, so an id from another project is 404 (or 400 when it is sent in a
body, such as a label or document id). Error codes: `unauthorized`, `not_found`,
`validation_failed`, `rate_limited`, `conflict`, `reauthentication_required`, `internal`.

| Method              | Path (after `/api/v1/projects`)                   | Notes                                                                                    |
| ------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| POST                | `/`                                               | Create project; five default columns; duplicate key 409                                  |
| GET, POST           | `/:key/commits`                                   | Timeline, cursor pages; create (one linked card at most, DECISIONS #59)                  |
| GET                 | `/:key/commits/latest`                            | Banner                                                                                   |
| PATCH, DELETE       | `/:key/commits/:id`                               | Only within 24 hours, else 409                                                           |
| GET                 | `/:key/board`                                     | Columns, cards (with label ids and checklist summary), labels                            |
| POST                | `/:key/cards`                                     | Number from `project.card_seq` in the same batch                                         |
| GET, PATCH, DELETE  | `/:key/cards/:number`                             | PATCH fields incl. `labelIds` and `documentIds` (replace the set, DECISIONS #60)         |
| POST                | `/:key/cards/:number/move`                        | `{ columnId, beforeId?, afterId? }`; position by fractional index (ADR 0005)             |
| POST                | `/:key/cards/:number/archive`                     |                                                                                          |
| POST, PATCH, DELETE | `/:key/cards/:number/checklist[/:itemId]`         |                                                                                          |
| POST, PATCH, DELETE | `/:key/labels[/:id]`                              | Name unique per project (409)                                                            |
| GET, POST           | `/:key/documents`                                 | `?type=prd\|erd\|doc`                                                                    |
| GET, PATCH, DELETE  | `/:key/documents/:id`                             | PATCH with `baseUpdatedAt`; stale 409 (#67); content > 500 KB 400; snapshot every 10 min |
| GET, POST           | `/:key/documents/:id/versions`                    | List; POST saves a version now                                                           |
| GET                 | `/:key/documents/:id/versions/:versionId`         |                                                                                          |
| POST                | `/:key/documents/:id/versions/:versionId/restore` | Snapshots the current text first (#66)                                                   |

### Routes added in Phase 3

All under `/api/v1/account` (session required, the user is always the session's user):

| Method | Path      | Input                                 | Output                       | Errors                                                                                 |
| ------ | --------- | ------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/`       |                                       | `{ id, name, email, image }` | 401                                                                                    |
| PATCH  | `/`       | `{ name }` (trimmed, 1 to 80)         | the renamed account          | 400 `validation_failed` with `fields.name`, 401, 429                                   |
| POST   | `/delete` | `{ email }` (the account's, any case) | 204, session cookie cleared  | 400 `validation_failed` with `fields.email`, 401, 403 `reauthentication_required`, 429 |

Sign-in now also offers Google (`/api/auth/sign-in/social` with `provider: "google"`), and
`/api/auth/revoke-sessions` signs out everywhere. Every `/api/v1` write is limited to 120 per
minute per user (429 `rate_limited` with `Retry-After`, DECISIONS #75).

### Routes added in Phase 4

Project management under `/api/v1/projects` (session required, every query filtered on the
session's user; another user's project is 404). Projects are addressed by key (DECISIONS #80).

| Method | Path            | Input                                                                                               | Output                                                                                                             | Errors                                                             |
| ------ | --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| GET    | `/`             | `status?` `active\|archived`, `sort?` `recent\|name\|updated` (default recent), `limit?`, `cursor?` | `{ items, nextCursor }`; items include `inProgressCount` and `updatedAt`                                           | 400 (`fields.cursor` when the cursor belongs to another sort), 401 |
| POST   | `/`             | `{ name, key?, color, description? }` (description trimmed, at most 500, empty is null)             | 201 project with five default columns                                                                              | 400, 401, 409 duplicate key, 429                                   |
| PATCH  | `/:key`         | `{ name?, description?, color? }`, at least one; key, status and unknown fields are dropped         | the updated project                                                                                                | 400, 401, 404, 409 when archived, 429                              |
| POST   | `/:key/archive` |                                                                                                     | the project (idempotent)                                                                                           | 401, 404, 429                                                      |
| POST   | `/:key/restore` |                                                                                                     | the project (idempotent)                                                                                           | 401, 404, 429                                                      |
| DELETE | `/:key`         |                                                                                                     | 204; R2 files under `u/<userId>/p/<projectId>/` first, then the row and every child row by cascade (DECISIONS #83) | 401, 404, 409 when not archived, 429                               |

Under `/api/v1/account`: `GET /` now includes `dismissedHints`, and `PUT /hints/:hint` (only
`commit-progress`) stores a dismissed first-run hint for the session's user: 204, idempotent,
400 for an unknown hint (DECISIONS #85).

Web routes: `/` (dashboard, `?view=archived`, `?sort=name|updated`), `/p/$key/board`
(`?new=card` opens the add-card field), `/p/$key/docs` (`?new=document`), `/p/$key/docs/$docId`,
`/p/$key/progress`, `/settings`.

### Routes added in Phase 5

Board columns under `/api/v1/projects/:key/columns` (same scope as every board route: another
user's project or column is 404, an archived project 409; DECISIONS #89 to #91):

| Method | Path   | Input                                                                                                     | Output                   | Errors                                                                                                                                                          |
| ------ | ------ | --------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/`    | `{ name }` (trimmed, 1 to 40)                                                                             | 201 `{ id, name }`, last | 400, 401, 404, 409 duplicate name (`fields.name`, any case) or 20 columns, 409 archived, 429                                                                    |
| PATCH  | `/:id` | `{ name?, afterId?, beforeId? }`; `afterId` and `beforeId` together (null at an end), at least one change | the column               | 400 (unknown or own neighbour), 401, 404, 409 duplicate name, 409 archived, 429                                                                                 |
| DELETE | `/:id` | query `moveCardsTo?` (another column of the board), required when the column holds cards                  | `{ movedCards }`         | 400 `fields.moveCardsTo` (unknown or same column), 401, 404, 409 `fields.id` last column, 409 `fields.moveCardsTo` cards without destination, 409 archived, 429 |

Cards:

| Method | Path                                                    | Input                                                                                       | Output                                       | Errors                                                                              |
| ------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| GET    | `/api/v1/cards/by-number/:ref`                          | `KEY-N`, any case                                                                           | `{ projectKey, projectName, number, title }` | 401, 404 (not an ID, not the user's, or not live)                                   |
| PUT    | `/api/v1/projects/:key/cards/:number/labels`            | `{ labelIds }` (max 20)                                                                     | the card detail                              | 400 (label of another project), 401, 404, 409 archived, 429                         |
| PATCH  | `/api/v1/projects/:key/cards/:number/checklist/:itemId` | `{ text?, done?, afterId?, beforeId? }`; `afterId` and `beforeId` together (null at an end) | the item                                     | 400 (unknown or own neighbour, or only one of the two), 401, 404, 409 archived, 429 |

`GET /projects/:key/cards/:number` now also returns `activity` (newest first, at most 50) and the
latest linked progress `commits` (at most 50). Card excerpts on the board are 1,000 characters.

Correction to the data model in section 3: `position` on `board_column`, `card` and
`checklist_item` is text (a fractional key, ADR 0005), not real, and `card.column_id` is
`ON DELETE SET NULL` with the guarded column delete of DECISIONS #91 instead of RESTRICT.

Database: migration `0002_steep_squadron_sinister.sql` adds `card_activity` (id, card_id with
cascade delete, type with a CHECK, from_value, to_value, created_at) and the index
`card_activity_card_created_idx`. Earlier migrations are unchanged. Apply locally with
`pnpm -C apps/api db:migrate:local`; never against production without the owner.

Web: `/p/$key/board?card=KEY-N` opens the card panel (a bare number still works); the filters
`label` and `priority` take several values.

## 5. Environment variables

API (`apps/api/.dev.vars`, validated with Zod on the first request in each isolate; if invalid, the response is a generic 500 and the details go to the log):

| Var                                    | Rule                                        | Notes                                                                                                            |
| -------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| ENVIRONMENT                            | `development \| preview \| production`      |                                                                                                                  |
| BETTER_AUTH_SECRET                     | string ≥ 32 chars                           | Generate with `openssl rand -base64 32`                                                                          |
| BETTER_AUTH_URL                        | URL                                         | Origin as the browser sees it: `http://localhost:5173` in dev                                                    |
| GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET | non-empty                                   | From your GitHub OAuth App; callback `<BETTER_AUTH_URL>/api/auth/callback/github`                                |
| RESEND_API_KEY                         | optional in development, required otherwise | Without it in dev, the magic link URL is written to the wrangler log                                             |
| MAIL_FROM                              | email                                       | For example `Jejak <login@your-domain>`; Resend needs a verified domain to send to addresses other than your own |

Web (`apps/web/.env`, Zod-validated in `vite.config.ts`): `API_DEV_ORIGIN` (default `http://localhost:8787`), the proxy target for the dev server. Because the app is single-origin, the browser bundle needs no other env vars.

## 6. Screens and states (this session)

| Screen / component              | States                                                                                                                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login `/login`                  | GitHub button (default/hover/focus/active/disabled/loading redirect); email form with visible label: idle, invalid email (inline message, input kept), submitting, sent ("Cek email kamu" + resend after cooldown), rate limited (429, says when to retry), network/server error with retry |
| Magic link landing              | Better Auth redirects to `callbackURL` `/`, or to `errorCallbackURL` `/login?error=…` (expired or used link; the message says to request a new link)                                                                                                                                        |
| Auth guard `_app`               | Checking session (skeleton shell), unauthenticated (redirect to `/login`), authenticated                                                                                                                                                                                                    |
| Sidebar                         | Projects loading (skeleton rows), error (message + retry), empty (one sentence), populated (key + name + color dot; active item marked by more than color); collapsed/expanded; mobile drawer (sheet); user footer with avatar/initials, email, "Keluar" (sign out with loading state)      |
| Home `/`                        | Redirects to the board of the most recently committed active project; with no projects, an empty state (see open question 4)                                                                                                                                                                |
| Project layout `/p/$projectKey` | Loading, 404 (a project that is not yours looks the same as one that does not exist; link back to `/`), error + retry, loaded: header with name, key and last commit date (Intl id-ID), tabs Board / Dokumen / Progress as real links with `aria-current`                                   |
| Board / Dokumen / Progress      | Empty state: one sentence saying what this tab will hold and that it is not built yet. No button, because the actions do not exist yet                                                                                                                                                      |
| Command palette (Ctrl/Cmd+K)    | Closed, open, filtering, no results; groups: Project (go to a project's board), Tab (current project), Tema (Terang/Gelap/Sistem). Focus trap, Esc closes, focus returns to the trigger                                                                                                     |
| Theme menu                      | Light / dark / system, persisted in localStorage, no flash on load                                                                                                                                                                                                                          |
| 404 route, route error boundary | Message + link to `/`                                                                                                                                                                                                                                                                       |

All copy lives in `src/strings.ts`. It is my draft and gets listed as draft in the report.

## 7. Design tokens

Defined once in `tokens.css` (`:root` and `.dark`) and mapped through Tailwind `@theme inline`. Tailwind's default color, font-size, radius and shadow scales are reset (`--color-*: initial` and so on), so values outside the scale do not compile. Spacing uses Tailwind's 4px multiplier; staying on 4/8/12/16/24/32/48 is enforced in review, not by the compiler.

**Color (accent: teal, provisional because the color in your answer was left blank)**

> Superseded: the final tokens (brand blue, renamed semantic tokens) are in
> `docs/design/COLOR_TOKENS.md`. This table is the Phase 1 plan as written.

| Token                                | Light                               | Dark                        | Contrast (measured)                     |
| ------------------------------------ | ----------------------------------- | --------------------------- | --------------------------------------- |
| background / surface / muted-surface | #ffffff / #fafafa / #f4f4f5         | #09090b / #18181b / #27272a |                                         |
| foreground                           | #18181b                             | #fafafa                     | 17.7 / 19.1                             |
| muted-foreground                     | #52525b                             | #a1a1aa                     | 7.7 / 7.8 (6.9 on #18181b)              |
| border (separators, decorative)      | #e4e4e7                             | #27272a                     | not required                            |
| input-border (controls)              | #71717a                             | #71717a                     | 4.8 / 4.1 (3.7 on #18181b), all ≥ 3:1   |
| accent                               | #0f766e (teal-700)                  | #2dd4bf (teal-400)          | 5.5 on white / 10.7 on #09090b          |
| accent-foreground                    | #ffffff                             | #09090b                     | 5.5 / 10.7                              |
| focus ring                           | = accent, 2px + 2px offset          | = accent                    | 5.5 / 9.5                               |
| danger                               | #b91c1c                             | #f87171                     | 6.5 / 7.2                               |
| success                              | #15803d                             | #4ade80                     | 5.0 / 11.4                              |
| warning                              | #92400e                             | #fbbf24                     | 7.1 / 11.9                              |
| info                                 | = accent                            | = accent                    |                                         |
| tag-slate/teal/amber/rose/green/sky  | 6 project/label dot colors per mode |                             | Always shown next to text (key or name) |

Why teal: it stays clear of the generic purple/blue ruled out by the PRD and is easy to tell apart from the red/amber semantic colors. Success green is close in hue, so success messages always carry an icon and text.

**Type:** Inter Variable (UI/body) and JetBrains Mono Variable (card IDs, code), 2 families. Scale: 12 / 13 / 14 (UI base) / 16 (document body) / 20 / 24 / 30. Weights 400 / 500 / 600. Line height 1.5 for text, 1.25 for headings.
**Spacing:** 4px base → 4, 8, 12, 16, 24, 32, 48. **Radius:** 6px (inputs, buttons, cards), 8px (dialog, popover), full (avatar). **Shadow:** 2 levels, both for floating layers only: popover/dropdown and dialog. **Border:** 1px.
**Motion:** 120 ms (hover, small changes) and 200 ms (panel/dialog), ease-out, turned off under `prefers-reduced-motion`.
**Density vs touch:** rows and buttons are 32-36px on `pointer: fine` and at least 44px on `pointer: coarse`.
**Breakpoints checked:** 320, 360, 768, 1024, 1440. Sidebar is a drawer below 768.

## 8. Slices (build order)

| #   | Slice                                                                                                                                                                                                      | Done when                                                                                                                                                                                                                                         | Linear issues                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | Repo and tooling: git init, pnpm workspace, Turborepo, TS strict base config, ESLint, Prettier, root scripts                                                                                               | `pnpm typecheck` and `pnpm lint` pass on all packages                                                                                                                                                                                             | RIZ-60, RIZ-61                                                                     |
| 2   | Data layer: Drizzle schema for all entities + Better Auth tables, migration 0000, wrangler.jsonc (D1, assets, envs), seed script                                                                           | Migration applies to local D1; seed inserts the rows; counts checked with `wrangler d1 execute`                                                                                                                                                   | RIZ-65, RIZ-82, RIZ-83, RIZ-90                                                     |
| 3   | API and auth end to end: env Zod, logger, error format, Better Auth (GitHub + magic link, Resend/dev mailer), rate limit, secure headers, require-session, projects routes, Vitest integration tests       | Tests pass: magic link sign-in → cookie → 200 own project; 401 without session; 404 for another user's project; 404 missing; 400 invalid key/query; pagination returns only own rows; 4th magic-link request in 60 s → 429; env schema unit tests | RIZ-62, RIZ-67 (Vitest part), RIZ-84, RIZ-85 (GitHub part), RIZ-86, RIZ-88, RIZ-89 |
| 4   | Web shell: tokens, fonts, shadcn, theme, login, guard, sidebar, project tabs with empty states, command palette, 404/error                                                                                 | typecheck/lint pass; magic-link login works in the browser pane with the seed user; layout checked at 320/360/768/1024/1440 in light and dark; keyboard-only pass (login, sidebar, palette, tabs)                                                 | RIZ-63, RIZ-73, RIZ-74, RIZ-75, RIZ-76, RIZ-87, RIZ-93, RIZ-96 (nav + theme part)  |
| 5   | Deploy config, docs, Linear: `env.preview` / `env.production` in wrangler.jsonc, deploy scripts (**not run**), README (setup, OAuth app, Resend, commands), DECISIONS.md, Linear status changes + comments | `wrangler deploy --dry-run` builds for production config; README commands re-run from a clean clone                                                                                                                                               | —                                                                                  |

Linear status plan: issues fully covered → Done; partly covered (RIZ-67 no Playwright, RIZ-85 no Google, RIZ-96 no card/commit actions) → In Progress with a comment saying what is left. RIZ-50 to RIZ-59: a comment with the working choice where one was made (50, 51, 52, 53, 55, 56, 57, 58); none get closed. RIZ-54 and RIZ-59 have no decision yet and get no comment. RIZ-64 (shared), RIZ-66 (R2) and RIZ-68/69 (CI, preview deploys) are not touched.

## 9. Risks and what is not built

Risks:

- **Production D1 `database_id` and secrets** need your Cloudflare login (`wrangler d1 create`, `wrangler secret put`). I will document the steps and not run them. Until then `env.production` cannot deploy, and that is stated in the README, not hidden.
- **GitHub OAuth needs an OAuth App you create.** I can only test the GitHub flow end to end after you put the client ID and secret in `.dev.vars`. The magic link flow can be tested without any keys.
- **Resend without a verified domain** only delivers to the Resend account owner's email. That is fine for dev; launch needs a domain.
- **Better Auth on D1:** the `database` rate-limit storage writes on every auth request. That is far below the 100k writes/day free quota at this scale, but it does count.
- **Brand-new major versions** (Vite 8, Vitest 5, ESLint 10, Tailwind 4.3): if a peer conflict appears during install, I drop to the previous minor/major and record it in DECISIONS.md.

Not built this session: project create/edit/archive UI and API, dashboard page, kanban, documents, progress commit, R2 uploads, Google login, account settings, Playwright e2e, CI and preview deploys, logo/favicon (RIZ-81), any actual deploy.

### Known gaps after Phase 5

- **Restore during an R2 delete (Phase 4).** Deleting an archived project removes its R2 files
  first, then the row. A restore that lands between the two steps brings back a project whose files
  are already gone. Not a board issue; left as is, to be closed with a "deleting" state on the
  project.
- **Project edit rollback has no automated test (Phase 4).** The optimistic rollback of the board
  (move, column move, create) is tested in `board.spec.ts` with a failing route; the same rollback
  in the project edit dialog is still only checked by hand.
- **E2E sign-in budget (Phase 5).** A full run sends 10 magic links, exactly the per-IP limit of
  10 per 15 minutes, and verifies about 12, over the 10 per minute; the sign-in helper waits out a
  429 on verification (`Retry-After`), but a send over the limit fails. A new spec that signs in,
  or a CI retry of one, needs a shared sign-in first (a setup project saving `storageState`).
- **Keyboard drag has no e2e of its own (Phase 5).** Moving a card by keyboard is tested with
  Shift+Left/Right; dnd-kit's keyboard sensor (Space, arrows, Space) and its announcements are
  wired but not driven by a test yet.
- **Not verifiable in this environment (Phase 5):** 60 fps scroll and drag with 200 cards on a real
  phone, long press on a real touch screen (the test drives Chromium touch events), and the
  board with a screen reader (NVDA, VoiceOver). These need the owner's devices.
