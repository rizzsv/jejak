# 0002. React + Vite for the frontend

- Status: Accepted
- Source: PRD ("React atau SvelteKit … belum diputuskan"); DECISIONS.md #9 (Phase 1 assumptions
  accepted by the owner)

## Context

The PRD left the framework open between React and SvelteKit. The app is a client-heavy SPA behind
a login: a kanban with drag and drop, a markdown document editor, a command palette. There is no
public content that needs server rendering for SEO. The API is already a Worker (ADR 0001).

## Decision

React 19 with Vite as a static SPA, TanStack Router (typed routes, loaders) and TanStack Query
(server cache). Tailwind with project tokens, shadcn/ui on Radix primitives, cmdk for the palette,
lucide-react for icons. dnd-kit is the planned drag-and-drop library for the kanban.

## Consequences

- The libraries the PRD names for the hard parts (dnd-kit, TipTap) are React-first.
- No SSR: the Worker serves `index.html` and assets; first load depends on bundle size. The main
  chunk is 178 kB gzip today (DECISIONS.md #43) and needs a budget as features land.
- Hono RPC types flow to the web through emitted declarations (`@vaaleant/api/app-type`), so the
  client is type-checked against the real routes.
