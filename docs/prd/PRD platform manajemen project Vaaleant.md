# PRD platform manajemen project Vaaleant

Dec 16, 2026 · @lena

## Ringkasan dan masalah

Vaaleant adalah ruang kerja project yang menyatukan kanban board, dokumen project (PRD, ERD, docs) dan catatan progress, supaya pengguna bisa langsung lanjut kerja setelah break tanpa lupa sampai mana.

Masalah yang diselesaikan:

- **Konteks hilang saat break.** Setelah cuti, cooldown atau pindah project beberapa hari, orang butuh waktu lama untuk ingat task terakhir dan langkah berikutnya.
- **Informasi project tercecer.** Task ada di satu tool, PRD di Google Docs, ERD di Figma atau dbdiagram, catatan di Notes. Tidak ada satu tempat yang menghubungkan semuanya.
- **Tool PM yang ada terlalu berat** untuk developer solo atau tim kecil yang cuma butuh board, dokumen dan log progress.

Nama produk final masih "by Vaaleant" dan dibahas di bagian Pertanyaan terbuka.

## Target pengguna

Pengguna utama MVP adalah developer solo dan freelancer yang mengerjakan beberapa project sekaligus dan sering berhenti di tengah jalan.

| Segmen | Kebutuhan utama | Prioritas |
| --- | --- | --- |
| Developer solo / indie hacker | Board ringan, PRD dan ERD di satu tempat, ingat progress setelah break | Utama (MVP) |
| Freelancer dengan banyak klien | Pisah project per klien, cepat pindah konteks | Utama (MVP) |
| Mahasiswa / tim tugas akhir | Board dan dokumen bersama, gratis | Kedua |
| Tim kecil startup (2–10 orang) | Kolaborasi, assign task, integrasi GitHub | Fase berikutnya |

Segmen final dan apakah produk ini untuk personal atau tim masih jadi pertanyaan terbuka.

## Tujuan dan non-tujuan

Tujuan MVP: pengguna bisa melanjutkan project mana pun dalam kurang dari 2 menit setelah break, karena board, dokumen dan catatan terakhir ada di satu halaman.

Tujuan:

- Satu project = satu ruang berisi kanban board, dokumen (PRD, ERD, docs) dan log progress.
- Catatan progress ("commit") gampang ditulis, cukup beberapa detik saat mau break.
- Bisa di-hosting dengan biaya Rp0 selama fase awal.

Non-tujuan (tidak dikerjakan di MVP):

- Fitur enterprise: SSO, audit log, permission granular.
- Gantt chart, time tracking untuk billing, dan resource planning.
- Editor diagram ERD sendiri; MVP cukup simpan ERD sebagai gambar, link, atau kode (misalnya DBML/Mermaid).
- Aplikasi mobile native; MVP berupa web app yang responsif.

## Fitur inti

Tiga fitur inti ini adalah ide awal produk dan semuanya masuk MVP.

### 1. Kanban board per project

User story: sebagai developer, gue mau lihat semua task project dalam kolom status supaya tahu apa yang lagi jalan dan apa yang berikutnya.

Acceptance criteria:

- [ ] User bisa membuat, mengganti nama dan mengarsipkan project.
- [ ] Setiap project punya board dengan kolom default: Backlog, To do, In progress, Review, Done.
- [ ] User bisa menambah, mengganti nama, mengurutkan dan menghapus kolom.
- [ ] Card punya judul, deskripsi (markdown), label, prioritas, due date dan checklist.
- [ ] Card bisa dipindah antar kolom dengan drag and drop, dan urutannya tersimpan setelah reload.
- [ ] Board bisa difilter berdasarkan label, prioritas dan teks.

### 2. Ruang dokumen project (PRD, ERD, docs)

User story: sebagai developer, gue mau PRD, ERD dan catatan teknis tersimpan di project yang sama supaya nggak perlu buka lima tool berbeda.

Acceptance criteria:

- [ ] Setiap project punya tab Dokumen dengan tiga tipe: PRD, ERD dan Docs umum.
- [ ] Dokumen ditulis dengan editor markdown dan bisa di-preview.
- [ ] ERD bisa disimpan sebagai kode Mermaid atau DBML yang dirender jadi diagram, atau sebagai gambar yang diunggah.
- [ ] Card kanban bisa menautkan satu atau lebih dokumen, dan dokumen menampilkan card yang menautnya.
- [ ] Setiap dokumen menyimpan riwayat versi sederhana (siapa, kapan, isi sebelumnya).

### 3. Progress commit dan resume

User story: sebagai developer yang sering break, gue mau menulis catatan singkat "sampai mana dan langkah berikutnya" supaya pas balik gue langsung tahu harus ngapain.

Acceptance criteria:

- [ ] Di setiap project ada tombol "Commit progress" yang membuka form singkat: apa yang selesai, posisi terakhir, langkah berikutnya, dan blocker (opsional).
- [ ] Commit bisa ditautkan ke card yang sedang dikerjakan.
- [ ] Commit tersimpan sebagai timeline per project, terbaru di atas.
- [ ] Saat project dibuka, commit terakhir dan langkah berikutnya tampil paling atas.
- [ ] Dashboard menampilkan semua project dengan tanggal commit terakhir, supaya kelihatan project mana yang lama ditinggal.

## Fitur tambahan yang diusulkan

Fitur di bawah ini masih usulan untuk fase setelah MVP, bukan keputusan; urutan dan cakupannya perlu dikonfirmasi.

| Fitur | Apa yang dilakukan | Kenapa berguna | Fase usulan |
| --- | --- | --- | --- |
| Resume card | Saat user kembali setelah lebih dari X jam, muncul ringkasan sesi terakhir: commit terakhir, card yang In progress, dan langkah berikutnya | Melengkapi progress commit; konteks langsung kembali tanpa mencari | Fase 1.5 (mudah, data sudah ada) |
| Focus timer | Pomodoro per card; saat sesi selesai, user diminta catatan singkat yang otomatis masuk ke log progress | Membuat commit jadi kebiasaan, bukan tugas tambahan | Fase 2 |
| PRD jadi task | Satu bagian PRD (heading) bisa diubah jadi card; card menaut balik ke bagian PRD atau tabel ERD | Menghubungkan "apa yang dibangun" dengan "apa yang dikerjakan" | Fase 2 |
| Integrasi GitHub | Hubungkan repo; commit dan PR yang menyebut ID card otomatis tampil di card itu | Progress terbaca tanpa update manual | Fase 2 |
| AI breakdown | Paste PRD, AI membuat draft card yang bisa diedit sebelum disimpan | Mempercepat setup project baru | Fase 3 (butuh biaya API) |
| Kolaborasi tim | Undang anggota, assign card, komentar | Membuka segmen tim kecil | Fase 3 |

AI breakdown memakai API model berbayar, jadi fitur ini tidak sepenuhnya gratis dan perlu batas pemakaian atau model sendiri dari user (bring your own key).

## Scope MVP vs fase berikutnya

MVP fokus ke tiga fitur inti untuk satu pengguna; kolaborasi, integrasi dan AI masuk fase berikutnya.

| Fase | Isi | Syarat lanjut ke fase berikutnya |
| --- | --- | --- |
| MVP | Login, CRUD project, kanban board, ruang dokumen (PRD, ERD, docs), progress commit, dashboard project | Pengguna awal memakai commit secara rutin dan balik lagi setelah break |
| Fase 1.5 | Resume card, pencarian global, ekspor project ke markdown | Feedback pengguna MVP terkumpul |
| Fase 2 | Focus timer, PRD jadi task, integrasi GitHub | Ada permintaan nyata untuk integrasi |
| Fase 3 | AI breakdown, kolaborasi tim, notifikasi | Model monetisasi diputuskan (biaya AI dan tim) |

Yang wajib ada di MVP:

1. Autentikasi (email magic link atau login GitHub/Google).
2. Dashboard daftar project dengan tanggal commit terakhir.
3. Kanban board per project.
4. Tab Dokumen dengan editor markdown dan render Mermaid/DBML untuk ERD.
5. Progress commit dan timeline-nya.
6. Responsif di layar HP untuk membaca dan menulis commit.

## Referensi UI/UX

UI Vaaleant mengambil pola dari Notion, Jira dan Linear, tapi tetap dengan tampilan dan branding sendiri; yang diambil adalah cara kerjanya, bukan desainnya.

| Referensi | Pola yang diambil | Dipakai di |
| --- | --- | --- |
| Notion | Dokumen berbasis blok, perintah "/" untuk menyisipkan heading, tabel, kode atau diagram, halaman bersarang | Ruang dokumen (PRD, ERD, docs) |
| Jira | Board dengan kolom status, panel detail card (deskripsi, label, prioritas, checklist, riwayat), filter board | Kanban board dan detail card |
| Linear | Tampilan minimalis dan rapi, respons instan, shortcut keyboard dan command palette (Cmd/Ctrl+K), ID card pendek | Navigasi seluruh app dan progress commit |

Acceptance criteria UI di MVP:

- [ ] Command palette (Cmd/Ctrl+K) untuk pindah project, membuat card dan menulis progress commit.
- [ ] Shortcut keyboard untuk aksi utama, misalnya C untuk card baru dan tombol untuk membuka form commit.
- [ ] Editor dokumen mendukung perintah "/" untuk menyisipkan blok.
- [ ] Detail card terbuka sebagai panel samping tanpa meninggalkan board.
- [ ] Mode terang dan gelap.

## Sistem desain visual

Tampilan Vaaleant tenang, padat dan netral seperti Linear, Jira dan Notion: teks yang jelas, warna abu-abu sebagai dasar, satu warna aksen, dan semua layar dibangun dari design token yang sama. Yang ditiru adalah rasa dan polanya, bukan logo, aset atau identitas merek ketiga produk itu.

### Tipografi

- **Font UI:** Inter (lisensi SIL Open Font License). Alternatif: Geist (juga SIL OFL).
- **Font kode dan ID card:** JetBrains Mono atau Geist Mono, keduanya gratis.
- **Ukuran dasar:** 14 px untuk teks UI, supaya padat seperti Linear dan Jira; 16 px untuk isi dokumen, supaya nyaman dibaca seperti Notion.
- **Skala ukuran:** 12, 13, 14, 16, 20, 24, 30 px. Tidak ada ukuran di luar skala ini.
- **Ketebalan:** 400 untuk teks, 500 untuk label dan tombol, 600 untuk judul. Tidak memakai 700 ke atas.
- **Tinggi baris:** 1,5 untuk teks dan isi dokumen, 1,25 untuk judul.
- **Gaya teks:** sentence case untuk judul dan tombol, tanpa huruf kapital semua kecuali label kecil.

### Warna

- **Dasar netral:** skala abu-abu (misalnya zinc dari Tailwind) untuk latar, border dan teks. Sebagian besar layar hanya memakai warna netral.
- **Satu warna aksen:** dipakai untuk aksi utama, fokus dan item terpilih saja. Warna finalnya masuk pertanyaan terbuka.
- **Warna semantik:** hijau untuk berhasil, kuning/amber untuk peringatan, merah untuk error atau hapus, aksen untuk info.
- **Mode terang dan gelap:** semua warna didefinisikan sebagai CSS variable (token) dengan nilai untuk dua mode, mengikuti struktur tema shadcn/ui.
- **Kontras:** teks memenuhi WCAG AA (rasio minimal 4,5:1).

### Spasi, grid dan bentuk

- **Grid spasi 4 px:** semua jarak kelipatan 4 (4, 8, 12, 16, 24, 32, 48).
- **Kepadatan:** baris list dan item menu setinggi 32–36 px; card kanban rapat dengan padding 12 px.
- **Radius:** 6 px untuk input, tombol dan card; 8 px untuk dialog dan popover.
- **Border:** 1 px warna netral sebagai pemisah utama, menggantikan bayangan.
- **Bayangan:** hanya untuk elemen yang melayang (dropdown, popover, dialog), tipis dan tanpa glow.

### Ikon, gerak dan komponen

- **Ikon:** satu set saja, Lucide (lisensi ISC), ukuran 16 px di UI dan stroke yang sama di semua tempat.
- **Gerak:** 120–200 ms, easing ease-out, hanya untuk membuka panel, dialog dan drag and drop. Gerakan dimatikan saat pengguna mengaktifkan prefers-reduced-motion.
- **Library komponen:** shadcn/ui di atas Radix UI dengan Tailwind CSS. Komponen yang belum ada dibuat dengan token dan pola yang sama.

### Gambar

Gambar hanya dibuat kalau sebuah layar benar-benar butuh, misalnya empty state atau halaman onboarding. Setiap gambar dibuat khusus untuk Vaaleant, memakai palet dan gaya dari token, dan dicek dengan aturan anti AI slop di bawah sebelum dipakai.

### Aturan anti AI slop

Setiap layar wajib lolos semua aturan ini sebelum dianggap selesai:

- [ ] Tidak ada gradasi ungu/biru generik, termasuk di tombol, latar atau teks.
- [ ] Tidak ada glassmorphism, blur latar atau efek glow sebagai dekorasi.
- [ ] Tidak ada emoji yang dipakai sebagai ikon.
- [ ] Tidak ada ilustrasi stok atau gambar yang terlihat dibuat AI secara asal (tangan aneh, gaya 3D generik, karakter blob).
- [ ] Tidak ada teks pengisi atau copy marketing kosong seperti "Supercharge your workflow"; semua teks UI menjelaskan fungsi dengan kalimat biasa.
- [ ] Tidak ada warna, ukuran font, spasi atau radius di luar design token.
- [ ] Semua layar dibangun dari komponen shadcn/ui dan token yang sama; tidak ada komponen yang di-styling sendiri tanpa alasan.
- [ ] Ikon hanya dari Lucide, tidak dicampur set lain.
- [ ] Empty state berisi satu kalimat penjelasan dan satu tombol aksi, bukan ilustrasi besar.

## Model data

MVP butuh tujuh entitas; semua data milik satu user dan dikelompokkan per project.

| Entitas | Field utama | Relasi |
| --- | --- | --- |
| User | id, email, nama, avatar, created\_at | Punya banyak Project |
| Project | id, user\_id, nama, deskripsi, warna, status (aktif/arsip), last\_commit\_at | Punya banyak Column, Card, Document, ProgressCommit |
| Column | id, project\_id, nama, posisi | Punya banyak Card |
| Card | id, project\_id, column\_id, judul, deskripsi, label, prioritas, due\_date, posisi | Tertaut ke banyak Document; dirujuk ProgressCommit |
| Document | id, project\_id, tipe (prd/erd/doc), judul, konten, format (markdown/mermaid/dbml/gambar), updated\_at | Punya banyak DocumentVersion; tertaut ke banyak Card |
| DocumentVersion | id, document\_id, konten, created\_at | Milik satu Document |
| ProgressCommit | id, project\_id, card\_id (opsional), selesai, posisi\_terakhir, langkah\_berikutnya, blocker, created\_at | Milik satu Project, opsional ke satu Card |

Tabel penghubung CardDocument (card\_id, document\_id) menyimpan relasi banyak-ke-banyak antara card dan dokumen. Fase 2 menambah FocusSession, GithubLink dan Member untuk kolaborasi.

## Tech stack dan rencana hosting gratis

Keputusan: TypeScript dari frontend sampai backend, semua di Cloudflare (Workers + D1 + R2), karena satu bahasa mempercepat MVP dan kuota gratisnya cukup tanpa project di-pause saat sepi.

Stack usulan:

- **Bahasa:** TypeScript di seluruh stack.
- **Backend/API:** Hono di Cloudflare Workers.
- **Database:** Cloudflare D1 (SQLite) dengan ORM Drizzle.
- **Frontend:** React atau SvelteKit, di-deploy ke Cloudflare Pages; pilihan framework belum diputuskan. Tailwind untuk styling dan library drag and drop (misalnya dnd-kit untuk React) untuk kanban.
- **File (gambar ERD, lampiran):** Cloudflare R2.
- **Auth:** library open source seperti Better Auth atau Auth.js, dengan login GitHub/Google dan magic link.
- **Editor dokumen:** editor markdown (misalnya Milkdown atau TipTap) plus renderer Mermaid.
- **Rust:** tidak dipakai di MVP. Opsi untuk nanti kalau ada proses berat, misalnya parsing atau generate dari PRD, dijalankan sebagai WebAssembly.

Kuota gratis Cloudflare per 16 Desember 2026 ([Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing)):

| Layanan | Kuota gratis |
| --- | --- |
| Workers | 100.000 request per hari, 10 ms CPU per request; request ke aset statis gratis tanpa batas |
| D1 | 5 juta baris dibaca per hari, 100.000 baris ditulis per hari, total 5 GB, 10 database |
| R2 | 10 GB per bulan, 1 juta operasi Class A, 10 juta operasi Class B, egress gratis |

Batas 10 ms CPU per request cukup untuk CRUD biasa, tapi render berat (misalnya ekspor PDF) sebaiknya dikerjakan di browser.

Alternatif: Vercel + Supabase. Lebih mudah untuk Next.js, tapi project Supabase gratis di-pause setelah 7 hari aktivitas rendah ([Supabase](https://supabase.com/docs/guides/platform/free-project-pausing)), dan tim Hobby Vercel bisa di-pause kalau melewati kuota ([Vercel](https://vercel.com/docs/limits/fair-use-guidelines)). Aturan pemakaian komersial di plan gratis kedua provider perlu dicek di syarat layanan mereka sebelum produk dijual.

AI breakdown (fase 3) adalah satu-satunya bagian yang butuh biaya, karena memakai API model AI.

## Metrik keberhasilan

Metrik utama: persentase sesi kerja yang diakhiri dengan progress commit, karena itu inti produk.

| Metrik | Definisi | Target awal |
| --- | --- | --- |
| Commit rate | Sesi kerja (buka project lalu ada aktivitas) yang diakhiri dengan progress commit | ≥ 50% |
| Waktu kembali ke konteks | Waktu dari buka project sampai aksi pertama di board atau dokumen | < 2 menit |
| Retensi 4 minggu | Pengguna yang masih membuka minimal 1 project di minggu ke-4 | ≥ 30% |
| Project aktif per pengguna | Rata-rata project dengan commit dalam 14 hari terakhir | ≥ 2 |
| Biaya hosting | Total tagihan infrastruktur per bulan | Rp0 selama MVP |

Target angka di atas adalah asumsi awal dan perlu disesuaikan setelah ada data dari pengguna pertama.

## Pertanyaan terbuka

- [ ] Apa nama produk finalnya, dan apakah "Vaaleant" nama brand atau nama studio?
- [ ] Produk ini untuk personal dulu, atau langsung mendukung tim?
- [ ] Model monetisasi: gratis selamanya, freemium, atau berbayar? Ini menentukan pilihan hosting dan biaya fitur AI.
- [ ] Apakah plan gratis Cloudflare (atau Vercel/Supabase) boleh dipakai untuk produk komersial? Cek syarat layanan sebelum launch.
- [ ] Format ERD: cukup kode Mermaid/DBML dan gambar, atau perlu editor diagram visual?
- [ ] Progress commit wajib diisi saat menutup project, atau cukup diingatkan?
- [ ] Bahasa antarmuka: Indonesia, Inggris, atau keduanya?
- [ ] Gambar yang "di-generate dulu" maksudnya gambar buatan AI, atau aset custom yang dibuat manual oleh desainer?
- [ ] Warna aksen Vaaleant apa?

## Sumber

- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing)
- [Supabase free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
