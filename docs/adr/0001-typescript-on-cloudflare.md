# 0001. TypeScript full stack on Cloudflare

- Status: Accepted
- Source: PRD "Tech stack dan rencana hosting gratis"; DECISIONS.md #9, #13; Linear RIZ-62, RIZ-70

## Context

Jejak is built by one person and must cost Rp0 to host during the MVP (PRD success metric). A
personal project tool is used in bursts: it can sit idle for weeks and must still open instantly
when the user comes back, because "back to context in under 2 minutes" is the core promise.

The PRD compared two free setups:

- **Cloudflare** (Workers + D1 + R2): 100,000 Worker requests per day with unlimited static asset
  requests, D1 with 5 GB and 5 million row reads per day, R2 with 10 GB and free egress.
- **Vercel + Supabase**: easier for Next.js, but a free Supabase project is paused after 7 days of
  low activity, and a Vercel Hobby team can be paused when it exceeds quota.

## Decision

TypeScript everywhere, hosted on Cloudflare: Hono on Workers for the API, D1 (SQLite) through
Drizzle, R2 for files.

One deviation from the PRD and from RIZ-62: the SPA is served by the **same Worker** through
Workers Static Assets instead of Cloudflare Pages. `pages.dev` and `workers.dev` are different
sites, so SameSite session cookies would break across them; one origin needs no CORS
(DECISIONS.md #13).

## Consequences

- No pausing: an idle project opens as fast as an active one.
- One language and one contract package (`@vaaleant/shared`, Zod) for API and web.
- 10 ms CPU per request on the free plan. CRUD fits; heavy work (PDF export, large parsing) runs in
  the browser or waits for ADR 0006.
- D1 is SQLite: no row-level security, so ownership is enforced in the data layer (every query in
  `apps/api/src/data` filters by `user_id`, routes cannot import the db) and covered by tests.
- Commercial use of the free plan is still an open PRD question; check the terms before launch.
