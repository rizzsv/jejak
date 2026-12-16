/*
 * Demo content for local development. Written as plain sentences about real portfolio work,
 * not lorem ipsum. Used only by scripts/seed.ts.
 */
import type { CARD_PRIORITIES } from "../src/schema/board";
import type { TAG_COLORS } from "../src/schema/columns";
import type { DOCUMENT_FORMATS, DOCUMENT_TYPES } from "../src/schema/documents";

type TagColor = (typeof TAG_COLORS)[number];

export interface SeedCard {
  title: string;
  column: number;
  priority: (typeof CARD_PRIORITIES)[number];
  labels: string[];
  description?: string;
  dueInDays?: number;
  checklist?: [string, boolean][];
}

export interface SeedDocument {
  type: (typeof DOCUMENT_TYPES)[number];
  format: (typeof DOCUMENT_FORMATS)[number];
  title: string;
  content: string;
  previousContent?: string;
  linkedCards: number[];
}

export interface SeedCommit {
  daysAgo: number;
  done: string;
  lastPosition: string;
  nextStep: string;
  blocker?: string;
  card?: number;
}

export interface SeedProject {
  key: string;
  name: string;
  description: string;
  color: TagColor;
  status: "active" | "archived";
  labels: [string, TagColor][];
  cards: SeedCard[];
  documents: SeedDocument[];
  commits: SeedCommit[];
}

export const DEFAULT_COLUMNS = ["Backlog", "To do", "In progress", "Review", "Done"];

const JEJAK_ERD = `erDiagram
  user ||--o{ project : memiliki
  project ||--o{ board_column : punya
  project ||--o{ card : punya
  board_column ||--o{ card : menampung
  card ||--o{ checklist_item : punya
  card }o--o{ label : diberi
  project ||--o{ document : punya
  document ||--o{ document_version : riwayat
  card }o--o{ document : menaut
  project ||--o{ progress_commit : mencatat
  card |o--o{ progress_commit : dirujuk`;

export const SEED_PROJECTS: SeedProject[] = [
  {
    key: "JJK",
    name: "Jejak",
    description:
      "Board, dokumen dan catatan progress per project, supaya bisa lanjut kerja setelah break.",
    color: "teal",
    status: "active",
    labels: [
      ["frontend", "sky"],
      ["backend", "green"],
      ["infra", "slate"],
      ["design", "pink"],
      ["bug", "rose"],
    ],
    cards: [
      {
        title: "Setup monorepo pnpm dan Turborepo",
        column: 4,
        priority: "high",
        labels: ["infra"],
      },
      {
        title: "Skema D1 untuk semua entitas MVP",
        column: 4,
        priority: "high",
        labels: ["backend"],
      },
      {
        title: "Login magic link lewat Resend",
        column: 3,
        priority: "high",
        labels: ["backend"],
        checklist: [
          ["Kirim email dari Worker", true],
          ["Batas 5 permintaan per 15 menit", true],
          ["Uji di inbox Gmail", false],
        ],
      },
      {
        title: "App shell: sidebar dan tab project",
        column: 2,
        priority: "medium",
        labels: ["frontend"],
        dueInDays: 3,
      },
      { title: "Command palette Ctrl+K", column: 2, priority: "medium", labels: ["frontend"] },
      {
        title: "Dialog Commit progress",
        column: 1,
        priority: "urgent",
        labels: ["frontend", "backend"],
        description:
          "Form empat isian: apa yang selesai, posisi terakhir, langkah berikutnya, blocker (opsional). Harus bisa diisi dalam beberapa detik.",
        dueInDays: 7,
        checklist: [
          ["Endpoint POST commit", false],
          ["Shortcut buka dialog", false],
          ["Tampil di HP", false],
        ],
      },
      {
        title: 'Banner "Terakhir kamu di sini" saat buka project',
        column: 1,
        priority: "high",
        labels: ["frontend"],
      },
      { title: "Timeline commit per project", column: 1, priority: "medium", labels: ["frontend"] },
      {
        title: "Drag and drop card antar kolom",
        column: 0,
        priority: "medium",
        labels: ["frontend"],
      },
      {
        title: "Filter board per label dan prioritas",
        column: 0,
        priority: "low",
        labels: ["frontend"],
      },
      {
        title: "Editor dokumen dengan perintah /",
        column: 0,
        priority: "medium",
        labels: ["frontend"],
      },
      { title: "Render ERD dari kode Mermaid", column: 0, priority: "low", labels: ["frontend"] },
      {
        title: "Tombol kirim ulang link login tidak menunggu cooldown",
        column: 3,
        priority: "medium",
        labels: ["bug", "frontend"],
      },
      { title: "Pilih warna aksen final", column: 0, priority: "none", labels: ["design"] },
    ],
    documents: [
      {
        type: "prd",
        format: "markdown",
        title: "PRD Jejak",
        content:
          "# PRD Jejak\n\n## Masalah\n\nSetelah cuti atau pindah project beberapa hari, butuh waktu lama untuk ingat task terakhir dan langkah berikutnya.\n\n## Tujuan MVP\n\nPengguna bisa melanjutkan project mana pun dalam kurang dari 2 menit setelah break.\n\n## Fitur inti\n\n1. Kanban board per project\n2. Ruang dokumen (PRD, ERD, docs)\n3. Progress commit dan resume\n",
        previousContent: "# PRD Jejak\n\n## Masalah\n\nKonteks hilang saat break.\n",
        linkedCards: [5, 6, 7],
      },
      { type: "erd", format: "mermaid", title: "ERD MVP", content: JEJAK_ERD, linkedCards: [1] },
      {
        type: "doc",
        format: "markdown",
        title: "Catatan deploy Cloudflare",
        content:
          "# Catatan deploy\n\n- Satu Worker melayani SPA dan /api.\n- Migrasi D1 dijalankan sebelum deploy.\n- Secret diatur lewat `wrangler secret put`, tidak pernah di repo.\n",
        linkedCards: [0],
      },
    ],
    commits: [
      {
        daysAgo: 1,
        done: "Skema D1 dan migrasi pertama jalan di lokal.",
        lastPosition: "Test integrasi route project lulus, tinggal app shell.",
        nextStep: "Sambungkan sidebar ke GET /api/v1/projects.",
        card: 3,
      },
      {
        daysAgo: 2,
        done: "Login magic link sampai ke log dev.",
        lastPosition: "Batas per email sudah ada, belum dicek di inbox Gmail.",
        nextStep: "Verifikasi domain pengirim di Resend.",
        blocker: "Domain belum dibeli.",
        card: 2,
      },
      {
        daysAgo: 3,
        done: "Token warna light dan dark dicek kontrasnya.",
        lastPosition: "Aksen teal sementara, semua pasangan teks lolos 4,5:1.",
        nextStep: "Pasang shadcn/ui dengan token itu.",
        card: 13,
      },
      {
        daysAgo: 4,
        done: "Monorepo, ESLint dan commitlint selesai.",
        lastPosition: "Semua package lolos typecheck.",
        nextStep: "Mulai skema database.",
        card: 0,
      },
      {
        daysAgo: 5,
        done: "Rencana teknis fase fondasi disetujui.",
        lastPosition: "Stack dan versi paket sudah dikunci di DECISIONS.md.",
        nextStep: "Inisialisasi monorepo.",
      },
      {
        daysAgo: 6,
        done: "PRD dan backlog Linear selesai ditulis.",
        lastPosition: "Milestone 0 sampai 12 sudah ada di Linear.",
        nextStep: "Setup repo.",
      },
    ],
  },
  {
    key: "WTK",
    name: "War Tiket & Flash Sale",
    description:
      "Backend Go untuk penjualan tiket yang tahan lonjakan, tanpa oversell dan tanpa double charge.",
    color: "amber",
    status: "active",
    labels: [
      ["api", "green"],
      ["redis", "rose"],
      ["load-test", "orange"],
    ],
    cards: [
      {
        title: "Endpoint reservasi kursi dengan lock Redis",
        column: 2,
        priority: "urgent",
        labels: ["api", "redis"],
        description:
          "Reservasi berlaku 10 menit. Kursi kembali tersedia kalau pembayaran tidak masuk.",
      },
      { title: "Idempotency key untuk pembayaran", column: 1, priority: "high", labels: ["api"] },
      { title: "Antrian virtual saat lonjakan", column: 1, priority: "high", labels: ["redis"] },
      {
        title: "Skenario k6: 10.000 pengguna dalam 1 menit",
        column: 0,
        priority: "medium",
        labels: ["load-test"],
        checklist: [
          ["Skrip login", true],
          ["Skrip checkout", false],
        ],
      },
      { title: "Dashboard sisa kuota tiket", column: 0, priority: "low", labels: ["api"] },
      {
        title: "Webhook pembayaran dari payment gateway",
        column: 1,
        priority: "high",
        labels: ["api"],
      },
      { title: "Rekonsiliasi transaksi harian", column: 0, priority: "medium", labels: ["api"] },
      { title: "Migrasi skema Postgres v2", column: 4, priority: "medium", labels: ["api"] },
      {
        title: "Benchmark lock Redis vs SELECT FOR UPDATE",
        column: 3,
        priority: "medium",
        labels: ["redis", "load-test"],
      },
      {
        title: "Rate limit per user di endpoint checkout",
        column: 0,
        priority: "high",
        labels: ["api", "redis"],
      },
    ],
    documents: [],
    commits: [
      {
        daysAgo: 20,
        done: "Lock Redis untuk reservasi kursi jalan di lokal.",
        lastPosition: "Benchmark baru separuh: lock Redis sudah diukur, SELECT FOR UPDATE belum.",
        nextStep: "Jalankan benchmark Postgres dengan 500 koneksi.",
        card: 8,
      },
      {
        daysAgo: 23,
        done: "Skema Postgres v2 dimigrasi.",
        lastPosition: "Tabel seat_hold dan payment_attempt sudah ada.",
        nextStep: "Tulis endpoint reservasi.",
        card: 7,
      },
      {
        daysAgo: 27,
        done: "Setup repo Go dan docker compose.",
        lastPosition: "Postgres dan Redis jalan di compose.",
        nextStep: "Desain skema v2.",
      },
    ],
  },
  {
    key: "PRT",
    name: "Situs Portofolio",
    description: "Situs statis berisi daftar project dan tulisan teknis.",
    color: "slate",
    status: "archived",
    labels: [["konten", "sky"]],
    cards: [
      { title: "Halaman daftar project", column: 4, priority: "medium", labels: ["konten"] },
      { title: "Tulisan: belajar Go dari nol", column: 4, priority: "low", labels: ["konten"] },
      { title: "Formulir kontak", column: 4, priority: "low", labels: [] },
      { title: "Ganti domain ke nama sendiri", column: 0, priority: "none", labels: [] },
    ],
    documents: [],
    commits: [
      {
        daysAgo: 60,
        done: "Situs dipindah ke hosting statis.",
        lastPosition: "Semua halaman sudah online.",
        nextStep: "Project diarsipkan, lanjut ke Jejak.",
      },
    ],
  },
];
