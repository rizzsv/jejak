# Component inventory

What exists, what each flow will need, and in which order to build it. Components are added when
the milestone that needs them starts, not ahead of time. They are written in the shadcn/ui style
(Radix primitive + Tailwind tokens) and live in `apps/web/src/components/ui`; there is no
`components.json` yet because nothing was generated with the shadcn CLI. Every component reads only
semantic tokens, so it works in light and dark without extra classes.

## Built (Phase 1)

| Component     | File                   | Variants / API                                                                                   | States covered                                                                |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Button        | `ui/button.tsx`        | `primary`, `secondary` (outline), `ghost`, `destructive`; `sm` 32, `md` 36, `icon` 32; `asChild` | hover, focus ring, disabled, `loading` (spinner + `aria-busy`), 44px on touch |
| Input         | `ui/input.tsx`         | 36px, 44px on touch                                                                              | placeholder, focus, disabled, `aria-invalid` red border                       |
| Label         | `ui/label.tsx`         | Radix label                                                                                      |                                                                               |
| Dialog        | `ui/dialog.tsx`        | Overlay + content, 8px radius, `shadow-md`                                                       | open/close animation, focus trap, Esc, returns focus                          |
| Sheet         | `ui/sheet.tsx`         | Left drawer, 280px                                                                               | slide in/out, focus trap, Esc                                                 |
| DropdownMenu  | `ui/dropdown-menu.tsx` | Item, RadioGroup/RadioItem, Label, Separator                                                     | keyboard navigation, checked state                                            |
| Command       | `ui/command.tsx`       | cmdk: Input, List (max 360px), Empty, Group, Item                                                | filtering, empty result                                                       |
| Tooltip       | `ui/misc.tsx`          | Supplementary hint only                                                                          | delayed open, fade                                                            |
| Skeleton      | `ui/misc.tsx`          | Muted block with pulse, `aria-hidden`                                                            | stops under reduced motion                                                    |
| Kbd           | `ui/misc.tsx`          | Shortcut hint, mono 12px                                                                         |                                                                               |
| Avatar        | `ui/misc.tsx`          | Image or initials                                                                                | image fallback                                                                |
| ColorDot      | `ui/misc.tsx`          | One of the 8 `tag-*` colors                                                                      |                                                                               |
| EmptyState    | `empty-state.tsx`      | Icon (16px in a 48px circle), title, one sentence, optional single action                        |                                                                               |
| ErrorState    | `error-state.tsx`      | Message + "Coba lagi"                                                                            |                                                                               |
| AppSidebar    | `app-sidebar.tsx`      | Expanded 240 / collapsed 56 / drawer                                                             | active project, loading, error, empty list                                    |
| CommandMenu   | `command-menu.tsx`     | Projects, tabs of current project, theme                                                         | Ctrl/Cmd+K, empty result                                                      |
| MagicLinkForm | `magic-link-form.tsx`  | Email form → "Cek email kamu" with resend cooldown                                               | validation, sending, sent, rate limited, failed                               |

## Built (Phase 2)

| Component                        | File                                     | Variants / API                                                                                   | States covered                                                                        |
| -------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Textarea                         | `ui/textarea.tsx`                        | Grows with content up to 176px (`max-h-textarea`), then scrolls                                  | focus, disabled, `aria-invalid`                                                       |
| Field                            | `ui/field.tsx`                           | Render prop: label + control + hint or error, wires `aria-describedby` and `aria-invalid`        | hint, error, optional marker                                                          |
| Alert                            | `ui/alert.tsx`                           | `info`, `warning`, `destructive` on `-subtle` backgrounds, with icon                             |                                                                                       |
| Toaster                          | `ui/toaster.tsx`                         | Sonner, unstyled with token classes, bottom right, close button; errors stay until dismissed     | polite live region, action button (retry)                                             |
| Select                           | `ui/select.tsx`                          | Radix Select                                                                                     | keyboard, disabled                                                                    |
| Badge                            | `ui/badge.tsx`                           | Neutral, 12px text                                                                               |                                                                                       |
| Checkbox                         | `ui/checkbox.tsx`                        | Radix Checkbox, 16px box                                                                         | checked, focus, disabled                                                              |
| Popover                          | `ui/popover.tsx`                         | 280px (`w-drawer`), `shadow-md`, 8px radius                                                      | Esc, focus return                                                                     |
| AlertDialog / ConfirmDialog      | `ui/alert-dialog.tsx`                    | Names the object; destructive button last; focus starts on Cancel                                | pending (button loading)                                                              |
| Tabs                             | `ui/tabs.tsx`                            | Radix Tabs (document types)                                                                      | arrow keys                                                                            |
| Separator                        | `ui/separator.tsx`                       | 1px `border`                                                                                     |                                                                                       |
| SidePanelContent                 | `ui/sheet.tsx`                           | Full screen below 1024px, 480px right panel (`w-panel`) from 1024px                              | slide from right, focus trap, Esc, reduced motion                                     |
| CommitDialog                     | `commit-dialog.tsx`                      | Shift+C or header button; draft kept per project; Ctrl/Cmd+Enter saves; one linked card          | validation, saving, draft restored, archived/locked 409                               |
| ResumeBanner                     | `resume-banner.tsx`                      | "Terakhir kamu di sini": last position, next step, blocker, linked card; dismiss per commit      | hidden without commits                                                                |
| CreateProjectDialog              | `create-project-dialog.tsx`              | Name, key suggested from the name until edited, color radios, description                        | duplicate key 409, invalid key                                                        |
| Markdown                         | `markdown.tsx`, `lib/markdown.ts`        | marked + DOMPurify; links open in a new tab with `noopener`                                      | scripts, styles, forms and iframes removed                                            |
| BoardView, SortableCard, AddCard | `board/board-view.tsx`, `board-card.tsx` | dnd-kit columns; pointer, touch (250ms hold) and keyboard (Space, arrows, Space) with id-ID text | optimistic move with rollback and retry toast, drag off while filtering or archived   |
| FilterBar                        | `board/filter-bar.tsx`                   | Search, label, priority in the URL                                                               | no match state                                                                        |
| CardPanel                        | `board/card-panel.tsx`                   | Title, column, priority, due date, labels, description, checklist, documents, archive, delete    | save status with retry, focus returns to the card                                     |
| MarkdownEditor + slash menu      | `docs/markdown-editor.tsx`               | Textarea combobox; `/` at line start opens a listbox at the caret                                | write, split, preview                                                                 |
| useAutosave                      | `docs/use-autosave.ts`                   | 1s debounce, `baseUpdatedAt`                                                                     | saving, saved, failed with retry, conflict (409), too large (>500 KB)                 |
| VersionPanel                     | `docs/version-panel.tsx`                 | List with author and time, preview, restore with confirm                                         | empty, loading, error                                                                 |
| Calendar                         | `ui/calendar.tsx`                        | react-day-picker, id-ID, Monday first, single selection; token classes only                      | today, selected, outside days, disabled, keyboard (arrows, Home/End, PageUp/PageDown) |
| ScrollArea                       | `ui/scroll-area.tsx`                     | Radix ScrollArea, 8px token-colored thumb; viewport is a focusable labelled region               | keyboard scrolling, vertical and horizontal                                           |

RIZ-76 lists 20 base components; all 20 exist and are shown in light and dark on `/design`. Calendar
is not used by a screen yet: the card due date keeps the native date input (DECISIONS #63). The `<Icon>` wrapper does
not exist yet; icons use `size-4` directly.

## Needed next, by flow

| Component            | Needed for (flow / Linear)    | Priority | Notes                                  |
| -------------------- | ----------------------------- | -------- | -------------------------------------- |
| Shortcut help dialog | `?` dialog (RIZ-97)           | P1       | Lists every shortcut from one registry |
| Column management    | Rename, add, delete (RIZ-104) | P1       | Not built in Phase 2 (DECISIONS #62)   |
| `<Icon>` wrapper     | RIZ-76                        | P1       | Fixes size 16 and stroke               |
| Resume card          | Phase 1.5 (RIZ-144)           | P2       | Not in the MVP                         |

Not planned: carousel, hover card, menubar, navigation menu, slider, toggle, breadcrumb (the PRD
has no flow that needs them).
