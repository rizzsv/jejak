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

RIZ-76 lists 20 base components; 10 exist (Button, Input, Label, Dialog, Sheet, DropdownMenu,
Command, Tooltip, Skeleton, Avatar). The `<Icon>` wrapper from RIZ-76 does not exist yet; icons use
`size-4` directly.

## Needed next, by flow

Priority follows the build order the owner set (progress commit → Kanban → documents) and the
flows in [USER_FLOWS.md](USER_FLOWS.md). P0 = needed by the next milestone that starts, P1 = later
in the MVP, P2 = after the MVP.

| Component                 | Needed for (flow / Linear)                                                          | Priority | Notes                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| Textarea                  | Commit form (F3, RIZ-122), project description (RIZ-94), card description (RIZ-105) | P0       | Same border/focus/invalid rules as Input; auto-grow up to 8 lines                       |
| FormField pattern         | Every form                                                                          | P0       | Label + control + help/error text wired with `aria-describedby`; not a new primitive    |
| Sonner (toast)            | "Progress tersimpan", "Project diarsipkan"                                          | P0       | Bottom right desktop, bottom center mobile; polite live region; no auto-hide for errors |
| Alert (inline banner)     | "Terakhir kamu di sini" banner (F4, RIZ-124), error banners                         | P0       | `info` / `destructive` / `warning` with `-subtle` backgrounds and an icon               |
| Popover                   | Link commit to card (RIZ-122), filters, date picker                                 | P0       | Background + `shadow-md`, 8px radius                                                    |
| AlertDialog               | Archive or delete project (RIZ-94), delete column/card, delete account (RIZ-91)     | P0       | Names the object; destructive button last; focus starts on Cancel                       |
| Badge                     | Project archived, labels, priority                                                  | P1       | 12px text, 6px radius, neutral by default                                               |
| Select                    | Priority, document type                                                             | P1       | Radix Select; native `<select>` on touch is acceptable                                  |
| Checkbox                  | Card checklist (RIZ-101/105)                                                        | P1       | 16px box, 44px hit area on touch                                                        |
| Calendar / DatePicker     | Card due date (RIZ-105)                                                             | P1       | Monday first, id-ID month names                                                         |
| ScrollArea                | Board columns, long sidebars                                                        | P1       | Only where native scroll looks wrong; keep keyboard scrolling                           |
| Separator                 | Menus, panels                                                                       | P1       | 1px `border`                                                                            |
| Tabs                      | Document types PRD / ERD / Docs (RIZ-112)                                           | P1       | Project tabs are links (routes), not Tabs                                               |
| KanbanColumn / KanbanCard | Board (RIZ-102/103)                                                                 | P1       | Card: 12px padding, title 14px, ID mono 12px, labels, priority icon                     |
| Side panel (card detail)  | Card detail (RIZ-105)                                                               | P1       | Sheet from the right on ≥1024px, full screen below                                      |
| Timeline item             | Progress timeline (RIZ-123)                                                         | P0       | Date, done, last position, next step, blocker, linked card                              |
| Shortcut help dialog      | `?` dialog (RIZ-97)                                                                 | P1       | Lists every shortcut from one registry                                                  |
| Editor + slash menu       | Documents (RIZ-113/114)                                                             | P1       | TipTap (ADR 0004, proposed); slash menu reuses Command in a Popover                     |
| `<Icon>` wrapper          | RIZ-76                                                                              | P1       | Fixes size 16 and stroke; add when the shadcn components are generated                  |
| Resume card               | Phase 1.5 (RIZ-144)                                                                 | P2       | Not in the MVP                                                                          |

Not planned: carousel, hover card, menubar, navigation menu, slider, toggle, breadcrumb (the PRD
has no flow that needs them).
