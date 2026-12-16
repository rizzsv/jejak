# User flows

Flows come before screens: the MVP is measured by a flow, "back to context in under 2 minutes"
(PRD). This document maps the six flows from RIZ-71 plus the authentication, navigation and global
flows they rely on. Each step names its screen and components; the states of every screen are in
[UX_SPECIFICATION.md](UX_SPECIFICATION.md).

Every flow has a **happy path** diagram and a separate **error and edge path** diagram. Step status:

- **Built**: works today on `feat/phase-2-design-system`.
- **MVP**: in the MVP, built in the milestone named (Linear).
- **Later**: after the MVP (PRD phase 1.5 or later). Shown only to mark the boundary; not designed
  further here.

Screen names used below: Login, Check email, Dashboard (`/`), Board (`/p/:key/board`), Documents
(`/p/:key/docs`), Progress (`/p/:key/progress`), Card panel, Commit dialog, Command palette,
Settings.

## Flow index

| #   | Flow               | Goal                                          | Status today                                                   |
| --- | ------------------ | --------------------------------------------- | -------------------------------------------------------------- |
| A   | Authentication     | Get in, stay in, get out                      | Built (magic link, GitHub); Google later                       |
| 1   | First time         | From sign-in to the first card                | Built (column management not yet)                              |
| 2   | Daily work         | Open a project and move work forward          | Built                                                          |
| 3   | Taking a break     | Leave a progress commit in seconds            | Built                                                          |
| 4   | Back after a break | First action within 2 clicks of the dashboard | Built                                                          |
| 5   | Documents          | Write a PRD, insert a diagram, link a card    | Built except diagrams (Mermaid/DBML)                           |
| 6   | Mobile             | Read the last position, write a commit        | Built                                                          |
| N   | Project navigation | Move between projects and tabs                | Built                                                          |
| G   | Global interaction | Palette, shortcuts, theme, errors             | Palette, theme, Shift+C and C built; `?` help (RIZ-97) not yet |

---

## A. Authentication

Entry: any URL while signed out. Components: MagicLinkForm, Button, Input, Label.

### Happy path

```mermaid
flowchart LR
  A["Open any page<br/>(signed out)"] --> B["Login<br/>?next=page"]
  B -->|Email| C["Check email<br/>15 min, single use"]
  C -->|Open link| D["Verify link<br/>(API)"]
  B -->|GitHub| E["GitHub consent"]
  E --> D2["OAuth callback<br/>(API)"]
  D --> F["Requested page<br/>(next)"]
  D2 --> F
```

| Step | Screen      | What the user does              | System response                                            | Status |
| ---- | ----------- | ------------------------------- | ---------------------------------------------------------- | ------ |
| 1    | any         | Opens a protected URL           | Redirect to `/login?next=<url>` (safe internal paths only) | Built  |
| 2    | Login       | Types email, "Kirim link masuk" | Validates format; sends the link; shows Check email        | Built  |
| 3    | Check email | Opens the link                  | Session cookie set; redirect to `next`                     | Built  |
| 2b   | Login       | "Lanjut dengan GitHub"          | OAuth; account created or linked; redirect to `next`       | Built  |
| 2c   | Login       | Google                          | Not offered yet (RIZ-85)                                   | MVP    |
| 4    | User menu   | "Keluar"                        | Session revoked, back to Login                             | Built  |

### Error and edge paths

```mermaid
flowchart LR
  L["Login"] -->|Invalid email| L1["Inline error under field<br/>focus stays in field"]
  L -->|Too many requests| L2["Wait message with time<br/>resend disabled"]
  L -->|Network down| L3["Send failed message<br/>retry"]
  C["Check email"] -->|Link expired or used| L4["Login with message<br/>request a new link"]
  C -->|Wrong address| L5["Use another email<br/>back to form"]
  G["GitHub"] -->|Cancelled or failed| L6["Login with message<br/>try again or use email"]
  G -->|Not configured| L7["GitHub button explains<br/>it is not set up"]
  S["Any page"] -->|Session expired| L8["Login ?next=page"]
```

---

## 1. First time

Entry: first successful sign-in. Goal: a board with the first card, no dead ends.

### Happy path

```mermaid
flowchart TD
  A["Landing page<br/>(Later, M9)"] -.-> B["Login"]
  B --> C["Dashboard<br/>empty state"]
  C -->|"Buat project"| D["Create project dialog"]
  D --> E["Board<br/>5 default columns"]
  E -->|"C or + Tambah card"| F["Inline new card"]
  F --> G["First card in Backlog"]
```

| Step | Screen                | Components                                       | System response                                                    | Status                                 |
| ---- | --------------------- | ------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------- |
| 1    | Login                 | MagicLinkForm                                    | Account created on first verified sign-in                          | Built                                  |
| 2    | Dashboard (empty)     | EmptyState + Button "Buat project"               | One sentence, one action                                           | Built (button opens the create dialog) |
| 3    | Create project dialog | Dialog, Input (name, key), Textarea, color radio | Key suggested from name, checked unique; Enter submits             | Built (Phase 2)                        |
| 4    | Board                 | KanbanColumn ×5                                  | Backlog, To do, In progress, Review, Done created with the project | Built (Phase 2)                        |
| 5    | Board                 | Inline card input                                | Card gets the next number (`KEY-1`), focus stays for the next card | Built (Phase 2)                        |

### Error and edge paths

```mermaid
flowchart TD
  D["Create project dialog"] -->|Name empty| D1["Field error<br/>dialog stays open"]
  D -->|Key taken| D2["Key field error<br/>suggest another key"]
  D -->|Save failed| D3["Error in dialog<br/>values kept, retry"]
  E["Board"] -->|Card title empty| E1["Nothing created<br/>input stays"]
  E -->|Card save failed| E2["Card marked unsaved<br/>retry or discard"]
```

Today the Dashboard does not exist yet: `/` opens the most recently active project, or shows the
"Belum ada project" empty state with no button, because project creation is not built (no fake
action).

---

## 2. Daily work

### Happy path

```mermaid
flowchart LR
  A["Dashboard"] -->|Click project| B["Board<br/>last position banner"]
  B -->|Drag card| C["Card in new column<br/>saved"]
  B -->|Open card| D["Card panel"]
  D -->|Linked PRD| E["Document<br/>(same project)"]
```

| Step | Screen     | Components                             | System response                                        | Status          |
| ---- | ---------- | -------------------------------------- | ------------------------------------------------------ | --------------- |
| 1    | Dashboard  | Project rows (name, key, last commit)  | Sorted by last commit, newest first                    | Built (RIZ-95)  |
| 2    | Board      | Alert banner, KanbanColumn, KanbanCard | Banner shows last commit's position and next step      | Built (Phase 2) |
| 3    | Board      | dnd-kit, keyboard move                 | Order saved with one write (ADR 0005); survives reload | Built (Phase 2) |
| 4    | Card panel | Sheet (right), Textarea, Badge         | Opens beside the board, URL updates, Esc closes        | Built (Phase 2) |
| 5    | Document   | Editor                                 | Opens the linked document; back returns to the card    | Built (Phase 2) |

### Error and edge paths

```mermaid
flowchart TD
  B["Board"] -->|Move failed| B1["Card returns to old place<br/>toast with retry"]
  B -->|Project gone or not yours| B2["Project not found<br/>back to projects"]
  D["Card panel"] -->|Linked document deleted| D1["Link shown as removed<br/>no broken page"]
  B -->|Load failed| B3["Error state<br/>Coba lagi"]
```

---

## 3. Taking a break

Goal from the PRD: a commit takes a few seconds.

### Happy path

```mermaid
flowchart TD
  A["Any project screen"] -->|"Shortcut or Ctrl/Cmd+K"| B["Commit dialog"]
  B -->|"Fill: done, last position,<br/>next step, blocker"| C["Save"]
  C --> D["Toast: saved<br/>dialog closes"]
  D --> E["User leaves"]
```

| Step | Screen        | Components                                                | System response                                     | Status          |
| ---- | ------------- | --------------------------------------------------------- | --------------------------------------------------- | --------------- |
| 1    | any project   | Shortcut (RIZ-97), Command palette item, header button    | Opens the dialog for the current project            | Built (Phase 2) |
| 2    | Commit dialog | Dialog, Textarea ×4 (blocker optional), Popover card link | In-progress card preselected when there is one      | Built (Phase 2) |
| 3    | Commit dialog | Button primary, Ctrl/Cmd+Enter                            | Saves, updates the project's last commit time       | Built (Phase 2) |
| 4    | any           | Toast                                                     | "Progress tersimpan"; focus returns to where it was | Built (Phase 2) |

### Error and edge paths

```mermaid
flowchart TD
  B["Commit dialog"] -->|Required field empty| B1["Field error<br/>focus first empty field"]
  B -->|Save failed| B2["Error in dialog<br/>text kept, retry"]
  B -->|Esc with text typed| B3["Ask to discard<br/>or keep editing"]
  B -->|Session expired| B4["Login ?next<br/>then back to project"]
```

Whether a commit is required before leaving or only reminded is an open decision (RIZ-56); this
flow covers the voluntary commit only.

---

## 4. Back after a break

The PRD target: from the dashboard to the first action in **at most 2 clicks**.

### Happy path

```mermaid
flowchart LR
  A["Dashboard<br/>sorted by last commit<br/>next step visible"] -->|"Click 1: project"| B["Board<br/>Terakhir kamu di sini banner"]
  B -->|"Click 2: linked card<br/>or next step"| C["First action<br/>card panel open"]
```

| Click | From      | To                            | What makes it possible                                      | Status          |
| ----- | --------- | ----------------------------- | ----------------------------------------------------------- | --------------- |
| 0     | Sign-in   | Dashboard                     | Session lasts; returning users land on `/`                  | Built (session) |
| 1     | Dashboard | Board of that project         | Projects sorted by last commit (API already sorts this way) | Built (RIZ-95)  |
| 2     | Banner    | Linked card in the card panel | Banner shows last position, next step and the linked card   | Built (Phase 2) |

Count check: 2 clicks. With the command palette it is Ctrl/Cmd+K, type, Enter, then one click.

### Error and edge paths

```mermaid
flowchart TD
  A["Dashboard"] -->|No commits yet| A1["Project shows<br/>Belum ada commit progress"]
  B["Board"] -->|No commit| B1["No banner<br/>board as usual"]
  B -->|Linked card archived or deleted| B2["Banner shows text only<br/>no dead link"]
  A -->|Session expired| A2["Login, then Dashboard"]
```

---

## 5. Documents

### Happy path

```mermaid
flowchart LR
  A["Documents tab"] -->|"Buat dokumen: PRD"| B["Editor"]
  B -->|"Type /"| C["Block menu"]
  C -->|Mermaid| D["Diagram block<br/>rendered preview"]
  B -->|"Tautkan card"| E["Card picker"]
  E --> F["Linked both ways"]
```

| Step | Screen    | Components                      | System response                                  | Status                                       |
| ---- | --------- | ------------------------------- | ------------------------------------------------ | -------------------------------------------- |
| 1    | Documents | Tabs (PRD, ERD, Docs), list     | Lists documents by type                          | Built (Phase 2)                              |
| 2    | Editor    | TipTap editor                   | Autosave with status ("Tersimpan")               | Built as a Markdown textarea (DECISIONS #61) |
| 3    | Editor    | Slash menu (Command in Popover) | Inserts heading, table, code, Mermaid, DBML      | Built (Phase 2)                              |
| 4    | Editor    | Mermaid / DBML renderer         | Renders in the browser                           | Not built yet (RIZ-116/117, DECISIONS #62)   |
| 5    | Editor    | Popover card picker             | Card shows the document; document shows the card | Built from the card panel (#60)              |

### Error and edge paths

```mermaid
flowchart TD
  B["Editor"] -->|Autosave failed| B1["Status: not saved<br/>retry, text kept"]
  B -->|Edited in another tab| B2["Conflict notice<br/>choose version"]
  D["Diagram block"] -->|Invalid Mermaid| D1["Error under block<br/>source kept"]
  U["Image upload"] -->|Too large or wrong type| U1["Field error<br/>nothing uploaded"]
```

---

## 6. Mobile

The PRD requires reading and writing commits on a phone, not full board editing.

### Happy path

```mermaid
flowchart LR
  A["Menu button"] --> B["Drawer<br/>project list"]
  B -->|Tap project| C["Project<br/>last position on top"]
  C -->|"Commit progress"| D["Commit dialog<br/>full screen"]
  D --> E["Toast: saved"]
```

| Step | Screen        | Components                       | System response                                  | Status                                       |
| ---- | ------------- | -------------------------------- | ------------------------------------------------ | -------------------------------------------- |
| 1    | any           | Top bar, Sheet drawer            | Drawer with projects, search, theme, account     | Built                                        |
| 2    | Project       | Header, banner                   | Last commit and next step shown before the board | Built (Phase 2)                              |
| 3    | Commit dialog | Dialog full screen, 44px targets | Same fields as desktop                           | Built as a scrolling dialog, not full screen |

### Error and edge paths

```mermaid
flowchart TD
  C["Project"] -->|Offline| C1["Network error state<br/>retry"]
  D["Commit dialog"] -->|Keyboard covers button| D1["Button stays visible<br/>above keyboard"]
  D -->|Save failed| D2["Error in dialog<br/>text kept"]
```

---

## N. Project navigation

```mermaid
flowchart LR
  A["Sidebar or drawer"] -->|Click project| B["/p/KEY/board"]
  P["Command palette"] -->|Project or tab| B
  B -->|Tab| C["Board, Dokumen, Progress"]
  U["Typed or shared URL"] --> B
```

```mermaid
flowchart TD
  U["URL /p/KEY"] -->|Invalid key format| N1["Project not found"]
  U -->|Not found or not yours| N1
  N1 -->|"Kembali ke project"| H["/"]
  U -->|API error| E1["Error state<br/>Coba lagi"]
  X["Unknown URL"] --> N2["Page not found<br/>Ke beranda"]
```

Built: sidebar with active project, collapse with `[`, mobile drawer, tabs as links, `/p/KEY`
redirects to the board, 404 for another user's project (never 403).

## G. Global interaction

| Interaction            | Trigger                    | Result                                                     | Status           |
| ---------------------- | -------------------------- | ---------------------------------------------------------- | ---------------- |
| Command palette        | Ctrl/Cmd+K, sidebar search | Projects, tabs of the current project, theme               | Built (RIZ-96)   |
| Palette: commit        | Ctrl/Cmd+K                 | "Commit progress" opens the commit dialog                  | Built (RIZ-122)  |
| Palette: new card      | Ctrl/Cmd+K                 | "Card baru" with project and column choice                 | MVP M5 (RIZ-106) |
| Collapse sidebar       | `[`                        | Sidebar 240 ↔ 56px, remembered                             | Built            |
| Shortcuts list         | `?`                        | Dialog listing every shortcut                              | MVP M4 (RIZ-97)  |
| New card               | `C` on the board           | Inline card input                                          | Built (RIZ-106)  |
| Theme                  | User menu, palette         | Light, dark, system; no flash on reload                    | Built            |
| Skip link              | Tab on page load           | "Lewati ke konten" jumps to main                           | Built            |
| Offline / server error | any request                | Error state with "Coba lagi"; nothing pretends to be saved | Built (pattern)  |
| Session expired        | any request returns 401    | Login with `next`                                          | Built (guard)    |
| Global search          | —                          | Search across cards, documents, commits                    | Later (RIZ-145)  |
| Resume card            | —                          | Automatic summary after a long break                       | Later (RIZ-144)  |
| Notifications, team    | —                          | —                                                          | Later (phase 3)  |
