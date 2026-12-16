/**
 * Every user-facing string lives here (id-ID, "kamu"). Components import from this module only,
 * so copy can be reviewed in one place and a second locale can be added later without hunting.
 */
export const strings = {
  app: {
    name: "Jejak",
    skipToContent: "Lewati ke konten",
  },
  common: {
    retry: "Coba lagi",
    loading: "Memuat…",
    close: "Tutup",
    back: "Kembali",
  },
  login: {
    title: "Masuk ke Jejak",
    subtitle: "Board, dokumen, dan catatan progress semua project kamu, di satu tempat.",
    github: "Lanjut dengan GitHub",
    githubUnavailable: "Login GitHub belum diatur di lingkungan ini.",
    divider: "atau",
    emailLabel: "Email",
    emailPlaceholder: "nama@contoh.com",
    emailSubmit: "Kirim link masuk",
    emailInvalid: "Format email belum benar. Contoh: nama@contoh.com",
    emailRequired: "Isi email kamu dulu.",
    sentTitle: "Cek email kamu",
    sentBody: (email: string) =>
      `Link masuk sudah dikirim ke ${email}. Link berlaku 15 menit dan cuma bisa dipakai sekali.`,
    resend: "Kirim ulang",
    resendIn: (seconds: number) => `Kirim ulang dalam ${String(seconds)} detik`,
    useOtherEmail: "Pakai email lain",
    rateLimited: (seconds: number | null) =>
      seconds === null
        ? "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi."
        : `Terlalu banyak percobaan. Coba lagi dalam ${formatWait(seconds)}.`,
    sendFailed: "Link belum terkirim. Cek koneksi kamu lalu coba lagi.",
    linkInvalid: "Link masuk sudah kedaluwarsa atau sudah dipakai. Minta link baru di bawah.",
    oauthFailed: "Login GitHub gagal. Coba lagi, atau masuk lewat email.",
  },
  nav: {
    allProjects: "Semua project",
    projects: "Project",
    noProjects: "Belum ada project aktif.",
    search: "Cari…",
    searchLabel: "Cari project atau perintah",
    collapseSidebar: "Ciutkan sidebar",
    expandSidebar: "Lebarkan sidebar",
    openMenu: "Buka menu",
    mainNav: "Navigasi utama",
    projectsError: "Daftar project gagal dimuat.",
  },
  user: {
    menu: "Menu akun",
    theme: "Tema",
    signOut: "Keluar",
    signingOut: "Sedang keluar…",
    version: (version: string) => `Versi ${version}`,
  },
  theme: {
    light: "Terang",
    dark: "Gelap",
    system: "Ikuti sistem",
  },
  command: {
    title: "Palet perintah",
    description: "Cari project, buka tab, atau ganti tema.",
    placeholder: "Ketik nama project atau perintah…",
    empty: "Tidak ada yang cocok.",
    groupProjects: "Project",
    groupTabs: "Tab project ini",
    groupTheme: "Tema",
    themeTo: (label: string) => `Tema: ${label}`,
  },
  dashboard: {
    title: "Project",
    listLabel: "Daftar project, urut dari commit terakhir",
    count: (count: number, more: boolean) => `${String(count)}${more ? "+" : ""} project aktif`,
    lastCommit: (date: string) => `Commit ${date}`,
    noCommit: "Belum ada commit",
    stale: "Lama tidak disentuh",
    loadMore: "Muat lagi",
    loadMoreError: "Project berikutnya gagal dimuat. Coba lagi.",
    loadError: "Daftar project gagal dimuat.",
  },
  project: {
    tabs: "Tab project",
    lastCommit: (date: string) => `Commit terakhir ${date}`,
    noCommitYet: "Belum ada commit progress",
    notFoundTitle: "Project tidak ditemukan",
    notFoundBody: "Project ini tidak ada, atau bukan milik akun kamu.",
    backToProjects: "Kembali ke project",
    loadError: "Project gagal dimuat.",
    archived: "Diarsipkan",
  },
  tabs: {
    board: "Board",
    docs: "Dokumen",
    progress: "Progress",
  },
  empty: {
    boardTitle: "Board belum tersedia",
    boardBody: "Kolom dan card akan muncul di sini setelah fitur board selesai dibangun.",
    docsTitle: "Dokumen belum tersedia",
    docsBody: "PRD, ERD, dan catatan project akan tampil di sini setelah fitur dokumen selesai.",
    progressTitle: "Riwayat progress belum tersedia",
    progressBody: "Commit progress yang kamu simpan akan muncul sebagai timeline di sini.",
    noProjectsTitle: "Belum ada project",
    noProjectsBody: "Project yang kamu buat akan muncul di sini.",
  },
  errors: {
    generic: "Terjadi kesalahan. Coba lagi sebentar lagi.",
    unexpectedTitle: "Ada yang tidak beres",
    unexpectedBody: "Halaman ini gagal dimuat. Coba lagi, atau muat ulang browser kamu.",
    network: "Tidak bisa terhubung ke server. Cek koneksi kamu.",
    notFoundTitle: "Halaman tidak ditemukan",
    notFoundBody: "Alamat ini tidak ada di Jejak.",
    home: "Ke beranda",
  },
} as const;

function formatWait(seconds: number): string {
  if (seconds < 60) return `${String(seconds)} detik`;
  return `${String(Math.ceil(seconds / 60))} menit`;
}
