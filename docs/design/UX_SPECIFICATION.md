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

## Dashboard `/` (Built in part, RIZ-95)

| Aspect      | Spec                                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Entry       | After sign-in, logo/home, "Kembali ke project" from not-found                                                            |
| Auth        | Required                                                                                                                 |
| Actions     | Open a project; "Buat project" (RIZ-94); show archived (RIZ-94)                                                          |
| Response    | Rows sorted by last commit (newest first): color dot, name, key, last commit relative date, next step of the last commit |
| Destination | `/p/KEY/board`                                                                                                           |
| Loading     | Five skeleton rows                                                                                                       |
| Empty       | "Belum ada project" + one sentence + "Buat project"                                                                      |
| Error       | Error state with "Coba lagi"                                                                                             |
| Success     | n/a (read-only list)                                                                                                     |

Built (`apps/web/src/routes/_app/index.tsx`, e2e `dashboard.spec.ts`):

- Active projects, 20 per page with "Muat lagi", in the API order (last commit, newest first).
- Row: color dot, name, key (mono), "Commit <relative date>" with the full date as a tooltip, or
  "Belum ada commit". Rows are 36px (44px on touch); on phones the date moves to a second line.
- "Lama tidak disentuh" in secondary text when the last commit (or, with no commit, the creation
  date) is more than 14 days old. Not a badge, not red.
- Keyboard: one row in the tab order; ↑ ↓ Home End move, Enter opens the board.
- Reached from "Semua project" in the sidebar and the command palette; sign-in lands here.
- "Berikutnya: …" under the row: next step of the last commit.
- "Buat project" in the header and in the empty state opens the create dialog (name, key
  suggested from the name, color, description); a new project gets five default columns.
- Loading skeleton of five rows, error state with "Coba lagi".

Not built yet: archived projects list (RIZ-94), number of cards In progress, sort by name or last
change.

## Project header and tabs `/p/:key` (Built)

| Aspect    | Spec                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry     | Sidebar, drawer, palette, URL. `/p/KEY` redirects to `/p/KEY/board`                                                                             |
| Auth      | Required; ownership checked by the API                                                                                                          |
| Shows     | Color dot, name (h1), key (mono), "Diarsipkan" badge, last commit relative date or "Belum ada commit progress", tabs Board / Dokumen / Progress |
| Loading   | Header skeleton (title, metadata, tabs)                                                                                                         |
| Not found | Invalid key format, missing or another user's project: "Project tidak ditemukan" + "Kembali ke project"                                         |
| Error     | Error state with "Coba lagi" (re-runs the loader)                                                                                               |

## Board tab (Built in Phase 2, `board.tsx`, e2e `workflow.spec.ts`)

| Aspect   | Spec                                                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Actions  | Add card (`C`, "+" per column), drag card, keyboard move, open card, filter by label/priority/text, manage columns (not built)      |
| Response | Optimistic move, one write; card number `KEY-n`                                                                                     |
| Loading  | Column skeletons with 3 card skeletons each                                                                                         |
| Empty    | New project: five default columns, empty column text "Belum ada card di kolom ini." + "Tambah card"                                 |
| Error    | Load: error state. Move failed: card returns, toast with retry. Filter with no result: "Tidak ada card yang cocok" + "Hapus filter" |
| Success  | Card stays where dropped after reload                                                                                               |

Column management (RIZ-104) is not built. Dragging is off while a filter is active or the project is
archived (DECISIONS #62); the banner and filters sit above the columns.

## Card panel (Built in Phase 2, RIZ-105)

Side panel on ≥1024px, full screen below; URL holds the card id so it can be shared and reloaded.
Fields: title, description (markdown), labels, priority, due date, checklist, linked documents.
Edits save on blur; a failed save keeps the text and shows "Belum tersimpan" with retry. Esc and the
close button return focus to the card on the board. Archived or deleted card: not-found state
inside the panel.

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

| Element          | Spec                                                                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar          | Projects (active ones), search button opening the palette, user menu (Settings, theme, version, sign out). Loading: skeleton rows. Error: "Daftar project gagal dimuat." with retry. Empty: "Belum ada project aktif." |
| Mobile top bar   | Menu button (44px) opening the drawer, app name                                                                                                                                                                        |
| Command palette  | Ctrl/Cmd+K. Groups: projects, tabs of the current project, theme. Empty result: "Tidak ada yang cocok."                                                                                                                |
| Page not found   | Unknown URL: "Halaman tidak ditemukan" + "Ke beranda"                                                                                                                                                                  |
| Unexpected error | "Ada yang tidak beres" + retry                                                                                                                                                                                         |
