# Contributing

Jejak is built by one person for now; these rules keep the codebase and the UI consistent as it
grows. Setup and scripts are in the [README](README.md).

## Workflow

- Branch from `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`. Open a pull request; CI must pass.
- Commits follow Conventional Commits (`feat(web): …`), enforced by commitlint. The pre-commit hook
  runs ESLint and Prettier on staged files.
- Reference the Linear issue in the PR (`Refs RIZ-123`). An issue is Done only when every acceptance
  criterion is met, with evidence (test, screenshot, CI run).
- Never commit secrets: `.dev.vars` and `.env*` are git-ignored; deployed secrets go through
  `wrangler secret put`.
- Nothing is deployed without the owner's explicit approval.

## Definition of done for UI work

The PRD's anti AI slop rules are part of the definition of done. The PR template repeats them as a
checklist, and light and dark screenshots are required for every UI change.

1. No generic purple/blue gradients, including buttons, backgrounds and text.
2. No glassmorphism, backdrop blur or glow as decoration.
3. No emoji used as icons.
4. No stock illustrations or careless AI-generated images (odd hands, generic 3D, blob characters).
5. No filler or empty marketing copy such as "Supercharge your workflow"; UI text explains what
   things do in plain sentences.
6. No color, font size, spacing or radius outside the design tokens.
7. Every screen is built from the same shadcn/ui components and tokens; no component styled on its
   own without a reason.
8. Icons only from Lucide, never mixed with another set.
9. Empty states are one explanatory sentence and one action button, not a large illustration.

### What is enforced automatically

| Rule | How                                                                                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | ESLint rejects `bg-gradient-*`, `bg-linear-*`, `bg-radial*`, `bg-conic-*`; `tokens.test.ts` fails on `gradient(` in the token file                                                                                         |
| 2    | ESLint rejects `backdrop-*`, `blur-*`, `drop-shadow-*`, `text-shadow-*`, `shadow-glow` and colored shadows such as `shadow-primary`                                                                                        |
| 6    | Tailwind's default scales are removed (classes outside the tokens emit no CSS) and ESLint rejects arbitrary values such as `p-[13px]`; palette classes (`bg-red-500`) and raw colors (`#1d4ed8`, `rgb(…)`) are lint errors |
| 8    | ESLint `no-restricted-imports` allows icons only from `lucide-react`                                                                                                                                                       |
| —    | `tokens.test.ts` recomputes WCAG AA contrast for every color pair in light and dark                                                                                                                                        |

Rules 3, 4, 5, 7 and 9 are checked by a person in review.

## Design references

- Tokens and components: [`docs/design/DESIGN_SYSTEM.md`](docs/design/DESIGN_SYSTEM.md)
- Colors and contrast: [`docs/design/COLOR_TOKENS.md`](docs/design/COLOR_TOKENS.md)
- Flows and screen states: [`docs/design/USER_FLOWS.md`](docs/design/USER_FLOWS.md),
  [`docs/design/UX_SPECIFICATION.md`](docs/design/UX_SPECIFICATION.md)
- Accessibility: [`docs/design/ACCESSIBILITY.md`](docs/design/ACCESSIBILITY.md)
- Images and empty states: [`docs/design/images.md`](docs/design/images.md)
- Architecture decisions: [`docs/adr`](docs/adr)
