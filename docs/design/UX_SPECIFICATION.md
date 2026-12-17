# UX specification

Per screen: how the user gets there, what they can do, what the system answers, where they end up,
the four states (loading, empty, error, success) and whether a session is required. Flows that
connect the screens are in [USER_FLOWS.md](USER_FLOWS.md); visual rules are in
[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

Status per screen: **Built**, **MVP** (with milestone), or **Later**. Specs for MVP screens describe
behavior the backend will support in that milestone; they are not built yet.

## Rules for every screen

1. **No dead ends.** Every empty, error and not-found state offers a way forward (retry, back to
   projects, home) or says honestly that the feature is not built yet.
2. **Show only what exists.** No button for a feature that is not built. Data shown comes from the
   API; nothing is faked or hard-coded.
3. **Loading.** Short waits show nothing: route skeletons appear only after 1s and then stay at
   least 500ms so they do not flicker (TanStack Router defaults `pendingMs` / `pendingMinMs`).
   Skeletons take the shape of the content, never a full-page spinner. Buttons that submit show a spinner inside and keep their label.
4. **Errors.** Plain Indonesian saying what failed and what to do, from `strings.ts`. API error codes
   map to copy: `validation_failed` → field errors, `rate_limited` → wait time from `Retry-After`,
   `not_found` → not-found state, `unauthorized` → Login with `next`, `reauthentication_required` →
   "sign in again" with a button, network failure →
   "Tidak bisa terhubung ke server. Cek koneksi kamu." User input is never cleared by an error.
5. **Success.** Inline change is the confirmation (the card moves, the row updates). A toast only
   when the result is not visible where the user is (commit saved, project archived).
6. **Empty.** One sentence and at most one action button, small Lucide icon (see
   [images.md](images.md)).
7. **Auth.** Everything except Login and the auth callbacks needs a session. Another user's
   resource answers 404 and looks exactly like a missing one.
8. **Focus.** After navigation focus goes to the main region (skip link target); after closing a
   dialog it returns to the trigger.

---

## Login `/login` (Built)

| Aspect      | Spec                                                                                                                                                                                                                                                                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry       | Any protected URL while signed out (`?next=` keeps the target), "Keluar", expired session                                                                                                                                                                                                                                                     |
| Auth        | None. A signed-in user who opens `/login` is sent to `next` or `/`                                                                                                                                                                                                                                                                            |
| Actions     | "Lanjut dengan GitHub"; email + "Kirim link masuk"                                                                                                                                                                                                                                                                                            |
| Response    | GitHub: OAuth redirect. Email: link sent, form replaced by "Cek email kamu" with the address                                                                                                                                                                                                                                                  |
| Destination | `next` (validated as an internal path) or `/`                                                                                                                                                                                                                                                                                                 |
| Loading     | Submit button spinner, label kept, fields disabled                                                                                                                                                                                                                                                                                            |
| Empty       | n/a                                                                                                                                                                                                                                                                                                                                           |
| Error       | Empty or invalid email: message under the field, focus back to it. Rate limited: wait time, resend disabled with countdown. Network: "Link belum terkirim…". Expired or used link: banner "Link masuk sudah kedaluwarsa atau sudah dipakai…". GitHub failed: banner with email alternative. GitHub not configured: explained under the button |
| Success     | "Cek email kamu": 15 minutes, single use, "Kirim ulang" after 30s, "Pakai email lain"                                                                                                                                                                                                                                                         |

## Dashboard `/` (Built, RIZ-95, RIZ-94)

| Aspect      | Spec                                                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry       | After sign-in, "Semua project" in the sidebar, the palette, "Kembali ke project" from not-found                                                               |
| Auth        | Required                                                                                                                                                      |
| Actions     | Open a project; "Buat project"; "…" menu per row (edit, archive; restore, permanent delete when archived); view Aktif / Diarsipkan; sort                      |
| Response    | Rows: color dot, name, key, next step of the last commit, cards In progress, "Lama tidak disentuh", last commit relative date with the full date as a tooltip |
| Destination | `/p/KEY/board`                                                                                                                                                |
| Loading     | Five skeleton rows                                                                                                                                            |
| Empty       | Active: "Belum ada project" + one sentence + "Buat project pertama". Archived: "Tidak ada project yang diarsipkan" + one sentence                             |
| Error       | Error state with "Coba lagi"; a failed next page shows an inline message and keeps "Muat lagi"                                                                |
| Success     | Archive and restore: toast, with "Batalkan" after archive. Edit: the change shows at once, rolled back with a toast if the server refuses. Delete: toast      |

Built (`apps/web/src/routes/_app/index.tsx`, e2e `dashboard.spec.ts` and `workflow.spec.ts`):

- 20 projects per page with "Muat lagi". Sort "Commit terakhir" (default), "Nama", "Terakhir
  diubah", kept in the URL (`?sort=`); the sort control shows once there are two projects.
- "Aktif" and "Diarsipkan" views as links (`?view=archived`). Archived rows show "Diarsipkan
  <relative date>", a "Pulihkan" button and the menu with "Hapus permanen…".
- Row: "n in progress" counts the cards in the In progress column (DECISIONS #81); hidden at 0.
- "Lama tidak disentuh" in secondary text after 14 days without a commit (or since creation).
  Not a badge, not red.
- Keyboard: one row (its link and its buttons) in the tab order; ↑ ↓ Home End move, Enter opens
  the board.
- "Buat project" in the header opens the create dialog (name, key suggested from the name and
  editable, description, color). After creating, the app goes to the new board.
- Permanent delete asks for the project name typed exactly and waits for the server; a failure
  stays in the dialog. Only archived projects can be deleted (DECISIONS #83).

## Project header and tabs `/p/:key` (Built)

| Aspect    | Spec                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Entry     | Sidebar, drawer, palette, G then B / D / P, URL. `/p/KEY` redirects to `/p/KEY/board`                                                                                    |
| Auth      | Required; ownership checked by the API                                                                                                                                   |
| Shows     | Color dot, name (h1), key (mono), description, "Diarsipkan" badge, last commit relative date or "Belum ada commit progress", "Commit progress" (Shift+C), "…" menu, tabs |
| Archived  | Read-only: no commit button, "Pulihkan" in the header; the API refuses writes (409)                                                                                      |
| Loading   | Header skeleton (title, metadata, tabs)                                                                                                                                  |
| Not found | Invalid key format, missing or another user's project: "Project tidak ditemukan" + "Kembali ke project"                                                                  |
| Error     | Error state with "Coba lagi" (re-runs the loader)                                                                                                                        |

Switching tabs is client-side and each tab keeps its own scroll position (DECISIONS #88).

## First run (RIZ-98)

- No projects: the dashboard's empty state, one sentence and "Buat project pertama". No tour, no
  illustration.
- New project: the board with five columns; on a keyboard device the empty Backlog says "Tekan C
  untuk menambah card." It goes away with the first card.
- First card and no commit yet: one line under the project header about "Commit progress", with
  a close button. Once closed it never shows again for that user, on any device (DECISIONS #85).
- Not verified: that a new user reaches a first commit without help. RIZ-98 asks for a test with
  three people, which only the owner can run.

## Board tab (Built in Phase 2 and 5, `board.tsx`, e2e `workflow.spec.ts`, `board.spec.ts`)

| Aspect   | Spec                                                                                                                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actions  | Add card (`C` in the focused column, "+" per column), drag card (mouse, long press on touch, keyboard), Shift+Left/Right to the next column, open card, filter by labels, priorities and text (`/`), copy the card ID (click it, Ctrl/Cmd+.), add, rename, reorder and delete columns |
| Response | Optimistic move and create; a reorder writes one row, a move to another column two (card and history); card ID `KEY-N` (ADR 0007)                                                                                                                                                     |
| Loading  | Column skeletons with 3 card skeletons each                                                                                                                                                                                                                                           |
| Empty    | New project: five default columns, empty column text "Belum ada card di kolom ini." + "Tambah card"                                                                                                                                                                                   |
| Error    | Load: error state. Move or column move failed: it goes back, toast with retry. Create failed: the card goes, the title is back in the field. Filter with no result: "Tidak ada card yang cocok" + "Hapus filter"                                                                      |
| Success  | Card and column stay where dropped after reload                                                                                                                                                                                                                                       |

Quick create: Enter saves and keeps the field open for the next title, Shift+Enter saves and opens
the card, Esc closes. The new card shows at once with a pending ID until the server answers.

Columns (RIZ-104): the column menu "Atur kolom X" has Ubah nama (inline, Enter or blur saves, Esc
cancels), Geser ke kiri/kanan and Hapus kolom; the header drag handle "Geser kolom X" moves it too.
Delete asks where the cards go (any other column; archived cards move with them). The last column
cannot be deleted; the menu says "Board butuh minimal satu kolom." Names are unique ignoring case,
at most 40 characters and 20 columns.

Filters (RIZ-107): Label and Prioritas are menus with checkboxes; several labels match any of them,
and labels with priorities must match both. Each column header shows "x dari y" while filtering.
Everything is in the URL. Dragging is off while a filter is active or the project is archived
(DECISIONS #62).

Phones (below 640 px): one column per screen (85% wide, snapping, the next one peeks in) with the
columns as tabs above ("Kolom board"); the tab of the column on screen is current. A swipe scrolls,
a long press (250 ms) picks up a card. Columns of more than 100 cards render cards off screen
lazily (`content-visibility`).

Moves are announced in a live region ("Card JJK-3 dipindah ke Review."). Under reduced motion the
drop animation and transitions are off.

## Card panel (Built in Phase 2 and 5, RIZ-105)

Side panel on ≥1024px, full screen below; the URL holds the card ID (`?card=JJK-12`) so it can be
shared and reloaded. Fields: title, description (markdown), labels, priority, due date, checklist,
linked documents and "Aktivitas" (created, column moves, priority, due date, archive and linked
commits, newest first). Title and description save 800 ms after typing stops and on blur or close;
a failed save keeps the text and shows "Belum tersimpan" with retry. J and K open the next and
previous card of the column. Checklist items move with "Naikkan" and "Turunkan" (shown on hover
or focus, always on touch screens); focus stays on the moved item. "Salin ID" copies the ID. Focus stays inside the panel; Esc and the
close button return focus to the card on the board. Archived or deleted card: not-found state
inside the panel.

Command palette: "Card baru" asks for project, column and title from anywhere; typing a card ID
(`jjk-12`) lists the card and opens it.

## Commit dialog (Built in Phase 2, RIZ-122)

| Aspect      | Spec                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------- |
| Entry       | Header button "Commit progress", shortcut, palette; from any screen of a project                  |
| Auth        | Required                                                                                          |
| Fields      | Apa yang selesai, Posisi terakhir, Langkah berikutnya (required); Blocker (optional); linked card |
| Response    | Saves; project last commit time updates everywhere                                                |
| Destination | Stays on the current screen; dialog closes                                                        |
| Loading     | Save button spinner                                                                               |
| Error       | Field errors; save failure inside the dialog with all text kept                                   |
| Success     | Toast "Progress tersimpan"                                                                        |

Shortcut Shift+C, header button and the palette. The draft is kept per project until saved or
"Buang draf"; Ctrl/Cmd+Enter saves. Edit and delete only within 24 hours (timeline).

## Progress tab (Built in Phase 2, RIZ-123)

Timeline newest first, grouped by day: time, the four fields, linked card. Loading: three skeleton entries. Empty:
"Belum ada commit progress." + "Commit progress". Error: error state with retry.

## "Terakhir kamu di sini" banner (Built in Phase 2, RIZ-124)

On the board when the project has a commit: last position, next step, linked card (link), relative
date. Info style (`info-subtle`, icon). No banner without a commit. If the linked card is gone, the
banner shows the text without a link. "Tutup" hides it until the next commit.

## Documents tab (Built in Phase 2, M6 in part)

List per type (PRD, ERD, Docs) with "Buat dokumen". Editor autosaves with a visible status
("Menyimpan…", "Tersimpan", "Belum tersimpan — Coba lagi"). Version history (RIZ-120) with
preview and restore. Empty per type: one sentence + "Buat dokumen". Built as a Markdown textarea
with a slash menu and write / split / preview (DECISIONS #61); a stale tab gets a conflict choice
(#67). Not built: compare two versions side by side, Mermaid/DBML rendering, image upload (#62).

## Settings (MVP M3, RIZ-91, Built)

Route `/settings`, opened from the user menu. One column of bordered sections:

| Section        | Spec                                                                                                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profile        | Avatar (from GitHub or Google, initials otherwise), display name (1 to 80 characters, field errors inline, toast "Nama tampilan disimpan."), email read-only with a hint that it is the sign-in identity                    |
| Theme          | Light, dark, follow system; saved on this device                                                                                                                                                                            |
| Sessions       | Sign out here; "Keluar dari semua perangkat" behind a confirm dialog revokes every session, this one included                                                                                                               |
| Delete account | Danger-bordered section naming everything that goes. The dialog asks for the account email; the destructive button stays disabled until it matches. A session older than a day gets "Masuk ulang" instead of deleting (#76) |

## Global elements (Built)

| Element          | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sidebar          | "Semua project", projects (active ones, with a "…" menu on hover or focus, always on touch), "Cari…" with Ctrl/Cmd K opening the palette (RIZ-93 names it "Cari atau jalankan perintah", which does not fit the 240px sidebar next to the shortcut; the full wording is its accessible name and the palette placeholder), Pengaturan, user menu (Settings, theme, version, sign out). Collapses with [ and remembers it. Loading: skeleton rows. Error: "Daftar project gagal dimuat." with retry. Empty: "Belum ada project aktif." |
| Mobile top bar   | Menu button (44px) opening the drawer, app name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Command palette  | Ctrl/Cmd+K, also in fields. Commands come from a registry (DECISIONS #87): "Project ini: <name>" first (commit, card, document, tabs, edit, archive or restore), then Navigasi (projects by name or key, all projects, settings), Buat (project), Tampilan (theme, sidebar, shortcuts). Once the user types, Navigasi comes first, so Ctrl/Cmd+K, one letter, Enter switches project. Shortcuts shown next to commands. Empty result: "Tidak ada yang cocok."                                                                        |
| Shortcuts        | One registry (DECISIONS #86): Ctrl/Cmd+K palette, ? list, [ sidebar, G then B / D / P tabs, Shift+C commit, C card, / board search, Esc closes. Single keys never fire while typing or with a dialog open. The ? dialog, tooltips and `aria-keyshortcuts` read the same list                                                                                                                                                                                                                                                         |
| Page not found   | Unknown URL: "Halaman tidak ditemukan" + "Ke beranda"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Unexpected error | "Ada yang tidak beres" + retry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
