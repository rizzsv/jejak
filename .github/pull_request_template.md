## What and why

<!-- One or two sentences. Link the Linear issue: Refs RIZ-123 -->

## How it was checked

<!-- Commands you ran and what you looked at. CI runs typecheck, lint, tests, build and Playwright. -->

## UI changes only

Screenshots, **light and dark**, desktop and mobile where the layout changes:

| Light | Dark |
| ----- | ---- |
|       |      |

Anti AI slop checklist (PRD). Every box must be ticked before an UI PR is merged:

- [ ] 1. No gradients (buttons, backgrounds, text). _Lint blocks `bg-gradient-*`, `bg-linear-*`, …_
- [ ] 2. No glassmorphism, backdrop blur or decorative glow. _Lint blocks `backdrop-*`, `blur-*`, glow shadows_
- [ ] 3. No emoji used as icons.
- [ ] 4. No stock illustrations or careless AI images (odd hands, generic 3D, blob characters).
- [ ] 5. No filler or marketing copy; UI text says what things do in plain sentences (`strings.ts`).
- [ ] 6. No color, font size, spacing or radius outside the design tokens. _Lint blocks arbitrary values_
- [ ] 7. Built from the shared shadcn/ui components and tokens; no one-off styled component without a reason.
- [ ] 8. Icons only from Lucide. _Lint blocks other icon imports_
- [ ] 9. Empty states are one sentence and at most one action button, no large illustration.

Also for UI:

- [ ] Keyboard: every action reachable by keyboard, focus visible, focus returns after closing dialogs.
- [ ] Loading, empty and error states handled (see `docs/design/UX_SPECIFICATION.md`).
