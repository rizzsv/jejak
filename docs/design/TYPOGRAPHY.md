# Typography

Source of truth: the `@theme` block in `apps/web/src/styles/app.css`. Tailwind's default type scale
is removed, so `text-4xl` or `text-[15px]` produce no CSS, and ESLint rejects arbitrary sizes and
weights above 600.

## Families

| Role                                    | Family                            | Loading                                                                            |
| --------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------- |
| UI and documents                        | Inter Variable (SIL OFL)          | Self-hosted (`@fontsource-variable/inter`), latin subset preloaded in `index.html` |
| Code, card IDs (`WEB-12`), project keys | JetBrains Mono Variable (SIL OFL) | Self-hosted (`@fontsource-variable/jetbrains-mono`), loaded on demand              |

- Inter features `cv11` (single-storey a) and `ss01` (open digits) are on for clearer numbers.
- Layout does not jump when Inter arrives: the fallback face "Inter Fallback" is Arial with
  `size-adjust: 107.12%` and matching ascent/descent overrides, so text keeps its width and height
  during the swap.

## Scale

| Class       | Size / line height | Use                                                          |
| ----------- | ------------------ | ------------------------------------------------------------ |
| `text-xs`   | 12 / 16            | Keyboard hints, badges, small uppercase labels, timestamps   |
| `text-sm`   | 13 / 20            | Secondary text, metadata, helper and error text under fields |
| `text-base` | 14 / 20            | Default UI text: lists, menus, buttons, inputs, card titles  |
| `text-lg`   | 16 / 24            | Document body text, emphasized UI text, empty-state titles   |
| `text-xl`   | 20 / 28            | Page title (project name), dialog titles                     |
| `text-2xl`  | 24 / 32            | Login heading, document H2                                   |
| `text-3xl`  | 30 / 36            | Document H1 only                                             |

The body is `text-base` (14px) so lists stay dense like Linear and Jira; documents use `text-lg`
(16px) for reading, as the PRD specifies.

**Line heights are snapped to the 4px grid.** The PRD asks for 1.5 for text and 1.25 for headings.
The 16px document text is exactly 1.5. UI text at 14px uses 20px (1.43) instead of 21px, and headings
use 28/32/36px (1.4 / 1.33 / 1.2) instead of 25/30/37.5px, so every line box stays a multiple of
4px. This is a deliberate deviation listed for review in the Phase 2 report.

## Weights

| Class           | Weight | Use                                        |
| --------------- | ------ | ------------------------------------------ |
| `font-normal`   | 400    | Body text                                  |
| `font-medium`   | 500    | Labels, buttons, active tab, selected item |
| `font-semibold` | 600    | Headings, project name                     |

No 700 or above (ESLint blocks `font-bold`, `font-extrabold`, `font-black`).

## Style rules

- Sentence case for headings, buttons and menu items: "Kirim link masuk", not "Kirim Link Masuk".
- Uppercase only for small labels (`text-xs`), never for headings or buttons.
- Numbers that change in place (counters, timers) use `tabular-nums`.
- Truncate single-line labels with `truncate` and keep the full text in `title` or the accessible
  name. Do not shrink text to fit.
- All copy lives in `apps/web/src/strings.ts` (id-ID, "kamu").

## Hierarchy example

```
Project name            text-xl  font-semibold            "War Tiket & Flash Sale"
Key and metadata        text-sm  font-mono / muted        "WTK · Commit terakhir 2 hari yang lalu"
Tab                     text-base font-medium when active "Board  Dokumen  Progress"
Card title              text-base                          "Validasi stok sebelum checkout"
Card ID                 text-xs  font-mono muted           "WTK-12"
Document H1 / H2 / body text-3xl / text-2xl / text-lg
```

The live version of this example belongs on the internal `/design` page (RIZ-77), which is not
built yet.
