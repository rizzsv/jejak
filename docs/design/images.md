# Images and empty states

PRD: images are made only when a screen really needs one; each is made for Jejak, uses the token
palette and passes the anti AI slop rules. Empty states are one sentence and one action, not a
large illustration (RIZ-80).

## Where images are allowed in the MVP

| Place                 | What                                    | Status                              |
| --------------------- | --------------------------------------- | ----------------------------------- |
| Logo and wordmark     | Vector, from tokens (RIZ-81)            | Accent decided (blue); not made yet |
| Favicon and app icons | Derived from the logo                   | Waits for the logo                  |
| Open Graph image      | Wordmark on a neutral background        | With the landing page (RIZ-141)     |
| User content          | ERD images and images in documents (R2) | MVP M6 (RIZ-118)                    |
| User avatars          | From GitHub, or initials                | Built                               |

Everything else, including empty states, onboarding, errors and the login page, uses **no images**:
a small Lucide icon at most.

## Making an image

Who makes images and whether "generated first" means AI-generated or custom assets is still open
(RIZ-53). Until it is decided, no generated image enters the repository. When it is decided, every
image must:

1. Be made for Jejak, not stock and not a recolored template.
2. Use only token colors (neutrals plus the accent) and flat shapes: no gradients, glow or glass.
3. Pass the anti AI slop rules in [CONTRIBUTING.md](../../CONTRIBUTING.md), checked in the PR with a
   light and dark screenshot.
4. Be SVG where possible; raster images are WebP/PNG, compressed, with explicit width and height so
   nothing shifts while loading.
5. Have alt text if it carries meaning, `alt=""` if decorative.

## Empty state pattern

Component: `apps/web/src/components/empty-state.tsx` (`<EmptyState>`), used by every screen.

```
   ( icon )          optional Lucide icon, 16px, in a 48px muted circle
  Title              text-lg, font-semibold, says what is missing
  One sentence.      text-base, muted, says what will appear here or what to do
  [ One action ]     optional, only when the action really exists
```

| Rule                                  | Why                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------ |
| At most one action button             | PRD anti AI slop rule 9                                                  |
| No button for a feature not built yet | Honest UI; today's board, documents and progress tabs have no button     |
| Sentence explains function, not mood  | "Commit progress yang kamu simpan akan muncul sebagai timeline di sini." |
| Same layout everywhere                | One component, no per-screen variants                                    |

Examples planned with their features: "Belum ada card di kolom ini." + "Tambah card" (Kanban),
"Belum ada commit progress." + "Commit progress" (progress), "Belum ada project" + "Buat project"
(dashboard).

The live example in the internal style guide (`/design`, RIZ-77) comes with that page.
