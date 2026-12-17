# Cloudflare: environments, R2 and pull request previews

Covers RIZ-66 (R2 file storage) and RIZ-69 (preview deploys). Nothing here has been run against
the Cloudflare account yet. Every step that creates a resource, sets a secret or deploys is an
**owner step** and needs the owner's approval first.

**Free tier only.** Do not enable a paid plan, Pay-as-you-go or a payment method for any of this.
If a step's cost cannot be confirmed as free, stop and do not run it.

## Environments

| Environment            | Worker                                                | D1                                 | R2 bucket                       | URL                                                    |
| ---------------------- | ----------------------------------------------------- | ---------------------------------- | ------------------------------- | ------------------------------------------------------ |
| local (`wrangler dev`) | `jejak` (local)                                       | `jejak-local` (Miniflare, on disk) | `jejak-files-local` (Miniflare) | http://localhost:5173 (Vite) → :8787                   |
| pull request preview   | `jejak-preview`, one Worker Preview per PR (`pr-<n>`) | `jejak-preview` (shared)           | `jejak-files-preview` (shared)  | `https://pr-<n>-jejak-preview.<subdomain>.workers.dev` |
| production             | `jejak-production`                                    | `jejak-production`                 | `jejak-files-production`        | not decided                                            |

All names come from `apps/api/wrangler.jsonc`. `pnpm -C apps/api test` checks the separation on
the resolved config (`ops/env-separation.ts`): every environment binds exactly one D1 and one R2,
nothing outside production binds a production resource, and the `previews` block of
`env.preview` binds the same preview resources as `env.preview`.

All pull request previews share one preview database and bucket. Data a preview writes stays
there after the preview is deleted. Treat it as disposable test data and never copy production
data into it.

## R2 file storage (RIZ-66)

- Binding `FILES`, one private bucket per environment (table above).
- Object keys: `u/{userId}/p/{projectId}/{fileId}.{ext}` (`apps/api/src/data/files.ts`). The user
  id comes first, so one prefix lists or deletes everything a user owns.
- Private. No r2.dev URL and no custom domain. Files are reached only through the Worker binding,
  so every read goes through the API's ownership checks. Never turn on public access as a
  shortcut.
- CORS is not needed while every read and write goes through the Worker. Direct browser uploads
  (presigned URLs) would need it; that is a separate decision (RIZ-118).
- Locally, `wrangler dev` and the tests use Miniflare's R2, so there is no account and no cost.
  `apps/api/test/files.test.ts` covers put, get, list and delete on the binding.

### Checking that a bucket is private

```sh
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… pnpm -C apps/api r2:verify jejak-files-production
```

Read-only. It checks that the bucket exists, r2.dev is off, no custom domain is attached, and an
unsigned request to the S3 endpoint is refused. Exit code 0 means private; anything else is a
failure. The token is sent only to `api.cloudflare.com`.

## Pull request previews (RIZ-69)

The app is one Worker serving the SPA and the API (ADR 0001), so previews use **Cloudflare Worker
Previews**, not Cloudflare Pages. `.github/workflows/preview.yml`:

- **On open, push or reopen** (same-repository PRs only; forks and Dependabot get no secrets):
  1. Preflight (`pnpm -C apps/api preview:check <pr>`), read-only: the workers.dev subdomain, the
     `jejak-preview` Worker, D1 `jejak-preview` and a private R2 `jejak-files-preview` must exist.
     If any is missing the job fails. **CI never creates Cloudflare resources.** `wrangler deploy`
     can provision missing D1 and R2 resources, and this check exists to stop that from happening.
     It also works out the preview URL.
  2. Builds `apps/web`, applies migrations to the preview D1 (forward-only, shared by all PRs).
  3. `wrangler preview --env preview --name pr-<n>` with `BETTER_AUTH_URL` set to the preview URL
     and `BUILD_VERSION` set to `pr-<n>-<sha7>`.
  4. Smoke test (`preview:smoke`): Wrangler reported the expected URL, and `/api/v1/health` answers
     `ok` with this build's version. Every `/api` request validates the config first, so missing
     secrets fail here.
  5. Posts or updates one PR comment with the URL.
- **On close:** deletes the Worker Preview (`wrangler preview delete`) if the PR has the preview
  comment, then updates the comment.

`BETTER_AUTH_URL` is never written into `env.preview` (or its `previews` block): every PR has its
own host, so the deploy step sets it with `--var` to the URL the preflight worked out. Wrangler
therefore warns on every `--env preview` command that `BETTER_AUTH_URL` exists at the top level but
not in `env.preview.vars`. That warning is expected; do not silence it by copying a value into the
file. A deploy without the `--var` fails closed: the Worker answers every `/api` request with a
generic 500 until the variable is set (`src/config.ts`), and the smoke test fails. Both rules are
tested offline (`ops/env-separation.test.ts`, `ops/preview-workflow.test.ts`).

Worker Previews (`wrangler preview`, `preview delete`, `preview base-config`) are an **open beta**
in Wrangler 4.173. Their flags were checked against `--help` of the installed version; recheck
them after a Wrangler upgrade, and expect the first real run to be the first end-to-end test.

Sign-in on previews uses the magic link only. GitHub OAuth is required in production alone,
because a GitHub OAuth app has a single callback URL and every preview has its own host. Without
GitHub credentials the login page shows "Login GitHub belum diatur di lingkungan ini."

Preview mail comes from `onboarding@resend.dev`. Resend only delivers that sender to the email
address of the Resend account, so on previews only the owner can sign in until a domain is
verified in Resend.

Preview URLs are public; workers.dev adds `X-Robots-Tag: noindex`. If previews must be private,
Cloudflare Access can protect them, but check first that the Zero Trust plan in question is free.
That is not set up.

### Switching previews on

Previews are off until the repository variable `PREVIEWS_ENABLED` is `true`. While it is off,
both jobs are skipped and nothing calls Cloudflare. Both jobs run in the GitHub environment
`preview`. Put the secrets there, and add required reviewers to approve each deploy by hand.

## One-time owner setup (not done)

Run from `apps/api` after `pnpm exec wrangler login`. Nothing here should cost money on the free
plan, but **check billing first** (see "Free tier" below). Each step needs the owner's approval.

1. **workers.dev subdomain**: Dashboard → Workers & Pages → choose a subdomain. The account has
   none yet.
2. **Resources**, created by name, never by a deploy:
   ```sh
   pnpm exec wrangler d1 create jejak-preview
   pnpm exec wrangler r2 bucket create jejak-files-preview
   ```
   Do not enable r2.dev or a custom domain on the bucket. Then
   `pnpm r2:verify jejak-files-preview` must print `PRIVATE`.
3. **First deploy of the preview Worker** (previews belong to an existing Worker):
   `pnpm -C ../web run build:preview && pnpm exec wrangler deploy --env preview --var BETTER_AUTH_URL:https://jejak-preview.<subdomain>.workers.dev`
4. **Preview secrets**, shared by every PR preview:
   ```sh
   pnpm exec wrangler preview base-config secret put BETTER_AUTH_SECRET --env preview   # 32+ random chars
   pnpm exec wrangler preview base-config secret put RESEND_API_KEY --env preview
   ```
5. **API token** (My Profile → API Tokens → Create custom token), scoped to this account only:

   | Permission                          | Why                                                                                    |
   | ----------------------------------- | -------------------------------------------------------------------------------------- |
   | Account · Workers Scripts · Edit    | `wrangler preview`, `preview delete`, Worker and subdomain lookups                     |
   | Account · D1 · Edit                 | `d1 migrations apply` on the preview D1, D1 lookup                                     |
   | Account · Workers R2 Storage · Read | Bucket, r2.dev and custom-domain checks in the preflight. If they answer 403, use Edit |
   | Account · Account Settings · Read   | Wrangler's account lookups                                                             |

   No zone permissions, no Edit on R2 unless the preflight needs it. Add an IP filter or an
   expiry date if you like.

6. **GitHub** (repo Settings → Environments → `preview`): secrets `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`; optional required reviewers. Then the repository variable
   `PREVIEWS_ENABLED=true`.
7. Push to a PR and check the job log: the preflight lists `ok` for every check, the smoke test
   reports the version, and the PR gets the comment.

Production follows the same steps with `jejak-production` / `jejak-files-production`,
`wrangler secret put … --env production` (plus `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`),
a decided domain for `BETTER_AUTH_URL` and `MAIL_FROM`, and `pnpm r2:verify jejak-files-production`.
There is no production workflow. A production deploy is a manual, approved step.

## Free tier

| Service        | Free allowance (per Cloudflare's plan pages; check before setup)                     | Use here                                      |
| -------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| Workers Free   | 100,000 requests/day; 100 Previews per Worker, 100 deployments per Preview           | One request per smoke test and manual testing |
| D1 Free        | 5 GB total storage; reads and writes per day are capped                              | Two small databases                           |
| R2             | 10 GB-month storage, 1M Class A and 10M Class B operations per month, no egress fees | Test files only                               |
| GitHub Actions | Free for public repositories                                                         | One job per push to a PR                      |

Workers and D1 on the Free plan stop serving at their limits rather than charging. **R2 is
different:** usage above the free allowance is billed if the account has R2 billing active. The
account already has one unrelated bucket, so R2 is enabled on it, and the billing state could not
be read with the available token (403). Before creating the buckets, the owner checks Billing →
Subscriptions and R2 usage in the dashboard. Previews only ever write test files.

Free-plan limits for Worker Previews (Cloudflare docs, read 2026-12-17): 100 Previews per Worker and
100 deployments per Preview; at either limit the oldest Preview or deployment is deleted
automatically. The Previews and pricing pages list no charge for Previews, but they do not say
"free" either.
