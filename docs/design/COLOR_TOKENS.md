# Color tokens

Source of truth: `apps/web/src/styles/app.css`. This page explains the tokens; the numbers below
were generated from that file and `apps/web/src/styles/tokens.test.ts` recomputes every ratio on
each test run, so a token change that breaks contrast fails CI.

PRD rules: zinc neutrals for most of the screen, **one** accent color for the main action, focus and
the selected item, green/amber/red for success/warning/error, the accent for info, light and dark
values for every token in the shadcn/ui theme structure, text at WCAG AA (4.5:1).

## Roles

| Token                                      | Use it for                                                                             | Never for                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------- |
| `background` / `foreground`                | Page and main text                                                                     |                               |
| `surface`                                  | Sidebar, mobile drawer, cards. Dialogs and menus use `background` with `shadow-md`     |                               |
| `muted` / `muted-foreground`               | Hover rows, skeletons, quiet fills / secondary text, metadata, placeholders            | Disabled meaning on its own   |
| `border`                                   | Decorative 1px dividers between regions                                                | Form control outlines (< 3:1) |
| `input`                                    | Outlines of inputs, selects, checkboxes, the secondary button                          |                               |
| `primary` / `primary-foreground`           | The single main action on a screen, active tab underline, links                        | Decoration, large fills       |
| `secondary` / `secondary-foreground`       | Neutral filled action next to a primary one                                            |                               |
| `accent` / `accent-foreground`             | Background and text of a selected item (current project in the sidebar, selected card) | Buttons                       |
| `destructive` (+ `-foreground`, `-subtle`) | Delete and irreversible actions, error text, error banners                             |                               |
| `success` (+ `-subtle`)                    | Saved, sent, done                                                                      | Primary actions               |
| `warning` (+ `-subtle`)                    | Needs attention but nothing is lost (rate limit wait, stale project)                   |                               |
| `info` (+ `-subtle`)                       | Neutral notices. Aliases of `primary` / `accent` (PRD: info uses the accent)           |                               |
| `ring`                                     | 2px focus outline with 2px offset; alias of `primary`                                  |                               |
| `overlay`                                  | Scrim behind dialogs and the mobile drawer                                             |                               |
| `tag-*`                                    | Project and label dots; always next to the project key or label name                   | Text color                    |

Status colors are never the only signal: every status has an icon or words with it.

## Values

| Token                      | Light               | Dark               |
| -------------------------- | ------------------- | ------------------ |
| `--background`             | `#ffffff`           | `#09090b`          |
| `--foreground`             | `#18181b`           | `#fafafa`          |
| `--surface`                | `#fafafa`           | `#18181b`          |
| `--muted`                  | `#f4f4f5`           | `#27272a`          |
| `--muted-foreground`       | `#52525b`           | `#a1a1aa`          |
| `--border`                 | `#e4e4e7`           | `#27272a`          |
| `--input`                  | `#71717a`           | `#71717a`          |
| `--primary`                | `#1d4ed8`           | `#60a5fa`          |
| `--primary-foreground`     | `#ffffff`           | `#172554`          |
| `--secondary`              | `#f4f4f5`           | `#27272a`          |
| `--secondary-foreground`   | `#18181b`           | `#fafafa`          |
| `--accent`                 | `#eff6ff`           | `#172554`          |
| `--accent-foreground`      | `#1e40af`           | `#93c5fd`          |
| `--destructive`            | `#b91c1c`           | `#f87171`          |
| `--destructive-foreground` | `#ffffff`           | `#09090b`          |
| `--destructive-subtle`     | `#fef2f2`           | `#450a0a`          |
| `--success`                | `#15803d`           | `#4ade80`          |
| `--success-subtle`         | `#f0fdf4`           | `#052e16`          |
| `--warning`                | `#a16207`           | `#fbbf24`          |
| `--warning-subtle`         | `#fffbeb`           | `#451a03`          |
| `--info`                   | `var(--primary)`    | `var(--primary)`   |
| `--info-subtle`            | `var(--accent)`     | `var(--accent)`    |
| `--ring`                   | `var(--primary)`    | `var(--primary)`   |
| `--overlay`                | `rgb(9 9 11 / 0.5)` | `rgb(0 0 0 / 0.7)` |

Tailwind classes use the same names: `bg-primary`, `text-muted-foreground`, `border-input`,
`bg-destructive-subtle`. Raw colors and Tailwind's default palette are not available (the default
color scale is reset), and arbitrary values are a lint error.

## Contrast (WCAG 2.x)

Text pairs need 4.5:1. Focus rings and control boundaries are non-text UI and need 3:1
(WCAG 1.4.11). `border` is decorative only and is intentionally below 3:1.

| Foreground             | Background         | Min   | Light | Dark  |
| ---------------------- | ------------------ | ----- | ----- | ----- |
| foreground             | background         | 4.5:1 | 17.72 | 19.06 |
| foreground             | surface            | 4.5:1 | 16.97 | 16.97 |
| muted-foreground       | background         | 4.5:1 | 7.73  | 7.76  |
| muted-foreground       | muted              | 4.5:1 | 7.03  | 5.81  |
| primary-foreground     | primary            | 4.5:1 | 6.70  | 5.78  |
| primary                | background         | 4.5:1 | 6.70  | 7.83  |
| secondary-foreground   | secondary          | 4.5:1 | 16.12 | 14.27 |
| accent-foreground      | accent             | 4.5:1 | 8.01  | 8.15  |
| destructive-foreground | destructive        | 4.5:1 | 6.47  | 7.19  |
| destructive            | background         | 4.5:1 | 6.47  | 7.19  |
| destructive            | destructive-subtle | 4.5:1 | 5.91  | 5.84  |
| success                | background         | 4.5:1 | 5.02  | 11.42 |
| success                | success-subtle     | 4.5:1 | 4.79  | 8.55  |
| warning                | background         | 4.5:1 | 4.92  | 11.92 |
| warning                | warning-subtle     | 4.5:1 | 4.75  | 8.97  |
| info                   | info-subtle        | 4.5:1 | 6.16  | 5.78  |
| ring                   | background         | 3:1   | 6.70  | 7.83  |
| input                  | background         | 3:1   | 4.83  | 4.12  |
| input                  | surface            | 3:1   | 4.63  | 3.67  |

### Label and project colors

Eight colors, chosen so a dot reaches 3:1 on every neutral surface in both modes. Light mode uses
darker shades than dark mode. Labels are always shown with their name, so color is never the only
way to tell them apart.

| Label  | Light     | on bg / surface / muted | Dark      | on bg / surface / muted |
| ------ | --------- | ----------------------- | --------- | ----------------------- |
| slate  | `#64748b` | 4.76 / 4.56 / 4.33      | `#94a3b8` | 7.76 / 6.91 / 5.81      |
| teal   | `#0d9488` | 3.74 / 3.59 / 3.41      | `#2dd4bf` | 10.69 / 9.52 / 8.00     |
| amber  | `#b45309` | 5.02 / 4.81 / 4.57      | `#fbbf24` | 11.92 / 10.61 / 8.92    |
| rose   | `#e11d48` | 4.70 / 4.50 / 4.27      | `#fb7185` | 7.39 / 6.58 / 5.53      |
| green  | `#15803d` | 5.02 / 4.81 / 4.56      | `#4ade80` | 11.42 / 10.17 / 8.55    |
| sky    | `#0284c7` | 4.10 / 3.92 / 3.73      | `#38bdf8` | 9.29 / 8.27 / 6.95      |
| orange | `#ea580c` | 3.56 / 3.41 / 3.24      | `#fb923c` | 8.79 / 7.83 / 6.58      |
| pink   | `#db2777` | 4.60 / 4.40 / 4.18      | `#f472b6` | 7.51 / 6.69 / 5.62      |

## Card priority (for the Kanban milestone)

The PRD and RIZ-73 ask for four levels told apart by **icon plus a neutral or semantic color**, not
a rainbow. Planned mapping (no new tokens needed; built with the board, not now):

| Level  | Icon (Lucide)   | Color              | Text label |
| ------ | --------------- | ------------------ | ---------- |
| Urgent | `circle-alert`  | `destructive`      | Mendesak   |
| High   | `signal-high`   | `warning`          | Tinggi     |
| Medium | `signal-medium` | `muted-foreground` | Sedang     |
| Low    | `signal-low`    | `muted-foreground` | Rendah     |

## Status colors stay distinct

Success, warning, destructive and info must never be mistaken for each other. `tokens.test.ts`
requires at least ΔE 12 (OKLab, ×100) between every pair in both modes:

| Pair                  | Light | Dark |
| --------------------- | ----- | ---- |
| info / success        | 30.3  | 27.0 |
| info / warning        | 34.0  | 33.0 |
| info / destructive    | 35.9  | 27.8 |
| success / warning     | 17.4  | 19.6 |
| success / destructive | 28.9  | 32.8 |
| warning / destructive | 13.2  | 21.2 |

Light-mode warning was `#92400e` (amber-800) until 2026-12-16. That brown-orange was only ΔE 8.9
from the destructive red. It is now `#a16207` (yellow-700, 4.92:1 on white, 4.75:1 on its subtle
background). Hue alone is never relied on: every status also has an icon and words.

## Brand color: blue (decided)

**Jejak's official brand color is blue: `#1d4ed8` in light mode, `#60a5fa` in dark mode.** The
owner approved it on 2026-12-16 (RIZ-51, DECISIONS.md #49). Do not change it without the owner's
approval; `tokens.test.ts` asserts both values, so a change cannot slip through unnoticed.

| Token                | Light                | Dark                 |
| -------------------- | -------------------- | -------------------- |
| `primary`            | `#1d4ed8` (blue-700) | `#60a5fa` (blue-400) |
| `primary-foreground` | `#ffffff`            | `#172554` (blue-950) |
| `accent`             | `#eff6ff` (blue-50)  | `#172554` (blue-950) |
| `accent-foreground`  | `#1e40af` (blue-800) | `#93c5fd` (blue-300) |
| `info`, `ring`       | = `primary`          | = `primary`          |

The one place outside `app.css` that needs a literal value is the magic-link email
(`apps/api/src/magic-link-email.ts`), because email clients do not support CSS variables. It uses
`#1d4ed8` too.

### Why blue (the comparison that was approved)

| Candidate          | Light / dark          | Main action text (L / D) | As text on page (L / D) | Selected item (L / D) | ΔE to success / warning / danger (light) |
| ------------------ | --------------------- | ------------------------ | ----------------------- | --------------------- | ---------------------------------------- |
| **Blue (chosen)**  | `#1d4ed8` / `#60a5fa` | 6.70 / 5.78              | 6.70 / 7.83             | 8.01 / 8.15           | 30.3 / 34.0 / 35.9                       |
| Teal (provisional) | `#0f766e` / `#2dd4bf` | 5.47 / 7.77              | 5.47 / 10.69            | 7.27 / 9.78           | **8.6** / 20.2 / 27.3                    |
| Indigo             | `#4338ca` / `#818cf8` | 7.90 / 5.36              | 7.90 / 6.67             | 8.88 / 8.02           | 32.4 / 30.9 / 33.7                       |
| Orange             | `#c2410c` / `#fb923c` | 5.18 / 6.92              | 5.18 / 8.79             | n/a                   | 25.9 / **9.6** / **6.1**                 |

Teal was too close to the success green while info uses the accent; indigo is the color most tied
to generic AI-made interfaces; orange collides with warning and danger. Blue is far from every
semantic color and reads as "info" without explanation. Its identity comes from type, density and
the wordmark, not from an unusual hue.

## Enforcement

- `tokens.test.ts`: WCAG contrast for every pair, ΔE between status colors, brand values, no
  gradients, every token defined in both modes.
- ESLint: Tailwind palette classes (`bg-red-500`, `text-white`) and raw color strings (`#1d4ed8`,
  `rgb(…)`, `oklch(…)`) are errors in `apps/web`; use the semantic tokens.
