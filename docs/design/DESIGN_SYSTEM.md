# Jejak design system

Calm, dense and neutral, in the spirit of Linear, Jira and Notion, but with Jejak's own identity:
grey as the base, one accent color, and every screen built from the same tokens and components. The
pattern is borrowed, never the logo, assets or look of those products (PRD "Sistem desain visual").

This page is the entry point. Details live in one place each:

| Topic                                  | Document                                         |
| -------------------------------------- | ------------------------------------------------ |
| Colors, contrast, accent decision      | [COLOR_TOKENS.md](COLOR_TOKENS.md)               |
| Fonts, scale, weights                  | [TYPOGRAPHY.md](TYPOGRAPHY.md)                   |
| Which components exist and which next  | [COMPONENT_INVENTORY.md](COMPONENT_INVENTORY.md) |
| Flows from login to resume             | [USER_FLOWS.md](USER_FLOWS.md)                   |
| Screens, states and behavior           | [UX_SPECIFICATION.md](UX_SPECIFICATION.md)       |
| Keyboard, screen readers, motion       | [ACCESSIBILITY.md](ACCESSIBILITY.md)             |
| Where images are allowed, empty states | [images.md](images.md)                           |
| Anti AI slop rules and enforcement     | [CONTRIBUTING.md](../../CONTRIBUTING.md)         |

Implementation: `apps/web/src/styles/app.css` (tokens), `apps/web/src/components/ui` (components).

## Brand color

Jejak's brand color is **blue**: `#1d4ed8` in light mode, `#60a5fa` in dark mode (approved by the
owner on 2026-12-16; do not change it without approval). It lives only in the `primary` token and
marks the one main action, focus and the selected item; `info` and the focus ring follow it. Most
of every screen stays zinc. Values, contrast and the comparison that led to blue:
[COLOR_TOKENS.md](COLOR_TOKENS.md#brand-color-blue-decided).

## Style guide

`/design` (RIZ-77) shows every token in both modes side by side, the type scale, spacing, radius,
shadow and each built component with its states. It exists in development (`pnpm dev`) and in
preview builds (`pnpm -C apps/web build:preview`, used by `deploy:preview`), and is left out of the
production build: there the path shows the normal not-found page. Source:
`apps/web/src/design/design-page.tsx`; e2e: `apps/web/e2e/design-system.spec.ts`.

## Principles

1. **Back to work in under two minutes.** The PRD's core metric. Every screen answers "where was I
   and what is next" before anything else; nothing decorative competes with that.
2. **Dense but readable.** 14px UI text, 32–36px rows, 12px card padding; 16px for documents.
3. **Neutral first, one accent.** Most of a screen is zinc. The accent marks the one main action,
   focus and the selected item, nothing else.
4. **Borders, not shadows.** 1px neutral borders separate regions. Shadows only on floating layers.
5. **Plain words.** Indonesian, "kamu", sentence case, saying what a thing does. No marketing copy.
6. **Honest states.** Every screen has designed loading, empty and error states, and shows only
   what the backend can really do (no fake buttons for features that do not exist yet).
7. **Keyboard and touch are equal.** Everything works by keyboard; touch targets are 44px.
8. **Tokens or nothing.** Values outside the tokens do not exist in the build and fail lint;
   components use semantic color tokens only (palette classes and raw colors are lint errors).

## Spacing and layout

4px grid with only these steps: `1`=4, `2`=8, `3`=12, `4`=16, `6`=24, `8`=32, `12`=48 px. Named
sizes for repeated layout dimensions:

| Token               | Value         | Use                                                               |
| ------------------- | ------------- | ----------------------------------------------------------------- |
| `control-sm`        | 32px          | Small buttons, icon buttons, menu rows                            |
| `control`           | 36px          | Default buttons, inputs, tabs                                     |
| `touch`             | 44px          | Minimum hit area on coarse pointers                               |
| `header`            | 56px          | Mobile top bar                                                    |
| `sidebar`           | 240px         | Expanded sidebar                                                  |
| `sidebar-collapsed` | 56px          | Collapsed sidebar (icons only)                                    |
| `drawer`            | 280px         | Mobile navigation drawer                                          |
| `command-list`      | 360px         | Max height of the command palette results                         |
| `textarea`          | 176px         | Max height of a growing textarea (about 8 lines), then it scrolls |
| `panel`             | 480px         | Card panel from 1024px (the version panel uses 768px, `w-3xl`)    |
| `column`            | 288px         | Kanban column from 640px                                          |
| `column-mobile`     | 85vw          | Kanban column on phones, so the next column peeks                 |
| `dialog`            | 100dvh − 32px | Max height of a dialog, which then scrolls inside                 |
| `editor`            | 60dvh         | Minimum height of the document editor                             |

Density: list rows and menu items 32–36px; Kanban cards 12px padding; page gutters 16px mobile,
24px desktop.

## Shape and elevation

| Token        | Value                                                    | Use                                                   |
| ------------ | -------------------------------------------------------- | ----------------------------------------------------- |
| `rounded-sm` | 4px                                                      | Checkboxes, tab triggers, inline code and small chips |
| `rounded-md` | 6px                                                      | Inputs, buttons, cards, badges                        |
| `rounded-lg` | 8px                                                      | Dialogs, popovers, sheets, palette                    |
| `border`     | 1px `--border`                                           | Region dividers (sidebar, header, cards)              |
| `shadow-sm`  | `0 1px 2px rgb(0 0 0 / .06)`                             | Dragged card (Kanban), raised inputs                  |
| `shadow-md`  | `0 8px 24px -4px rgb(0 0 0 / .16), 0 2px 6px -2px …/.08` | Dropdowns, popovers, dialogs, palette                 |

No other radius or shadow exists. No glow, no colored shadow, no blur (lint-enforced).

## Iconography

- Lucide only (`lucide-react`), enforced by `no-restricted-imports`.
- 16px (`size-4`) in UI and a 2px stroke everywhere, set once by `<Icon>` (`ui/icon.tsx`); render
  Lucide icons only through it.
- Icons next to text are decorative (`aria-hidden="true"`); icon-only buttons need `aria-label`
  and, on desktop, a tooltip.
- No emoji as icons. No brand logos (Lucide 1.x has none; the GitHub button is text-only).

## Motion and states

- Durations: `--duration-fast` 120ms (closing, hover, color), `--duration-base` 200ms (opening).
  Easing `--ease-out` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- Motion only for opening and closing panels, dialogs, popovers and the drawer, and (later) drag
  and drop. Nothing animates on page load or scroll.
- `prefers-reduced-motion: reduce` sets every animation and transition to ~0ms (global rule in
  `app.css`).
- Interaction states, the same for every control:

| State             | Treatment                                                                   |
| ----------------- | --------------------------------------------------------------------------- |
| Hover             | `bg-muted` (ghost, secondary, rows) or 90% opacity (filled buttons)         |
| Focus             | 2px `--ring` outline, 2px offset, only on `:focus-visible`                  |
| Active / selected | `bg-accent text-accent-foreground`, or primary underline for tabs           |
| Disabled          | 50% opacity, `cursor-not-allowed`, still announced by screen readers        |
| Loading           | Spinner inside the button, label kept, `aria-busy`; skeletons for content   |
| Invalid           | `border-destructive` + message under the field linked by `aria-describedby` |

## Breakpoints

Tailwind defaults are kept. The app uses one main breakpoint:

| Range           | Layout                                                                              |
| --------------- | ----------------------------------------------------------------------------------- |
| < 768px         | Top bar (56px) with menu button; navigation in a left drawer (280px); single column |
| ≥ 768px (`md`)  | Fixed sidebar (240px, collapsible to 56px with `[`); content beside it              |
| ≥ 1024px (`lg`) | Card detail opens as a side panel next to the board (Kanban milestone)              |

There are no Figma wireframes or mockups (DECISIONS #54): screens are built in code and checked in
the browser at 390px (mobile) and 1440px (desktop). Touch devices
(`pointer: coarse`) get 44px controls through the `tap-target` utility and `coarse:` variant,
independent of width.

## Light and dark

- Three choices in the user menu and command palette: Terang, Gelap, Ikuti sistem. Stored in
  `localStorage`; `public/theme-init.js` sets the `.dark` class before first paint, so reloads never
  flash the wrong theme.
- Every color token has both values (checked by `tokens.test.ts`). Dark mode is not an inversion:
  surfaces get lighter as they rise (`background` → `surface` → `muted`), and accent colors are
  lighter tints so they keep contrast on dark grey.

## Component specs

The specs of the components that exist today (variants, sizes, states) and the order in which
missing ones are added are in [COMPONENT_INVENTORY.md](COMPONENT_INVENTORY.md).
