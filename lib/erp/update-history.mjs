// Newest first. A null commit marks a VPS update shipped from the working tree.
// The three Git checkpoints come from the SKYDIO ERP V2.0 Master Development Log.
export const updateHistory = [
  {
    version: "V2.0 · Update 08",
    title: "Riwayat pembaruan sistem",
    details: ["Audit History menampilkan pembaruan ERP terbaru, rincian perubahan, dan kode commit yang dapat diverifikasi."],
    commit: null
  },
  {
    version: "V2.0 · Update 07",
    title: "Administration",
    details: [
      "Settings menjadi pusat navigasi untuk akun, peran, izin, dan riwayat pembaruan.",
      "Role Management menjelaskan cakupan peran. Permissions menampilkan izin yang diberikan dan menautkan ke Tim & Akses.",
      "Form penugasan dan pemberian akses menyesuaikan jumlah kolom dengan lebar panel."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 06",
    title: "Workspace responsif",
    details: [
      "Halaman ERP memakai seluruh lebar yang tersedia di desktop.",
      "Panel proyek berada di samping tab vertikal pada desktop dan di bawahnya pada ponsel."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 05",
    title: "shadcn/ui dan tipografi",
    details: [
      "Dashboard memakai komponen shadcn/ui untuk kartu, tombol, sidebar, dan status data kosong.",
      "DM Sans dipakai untuk judul dan header. Inter Tight dipakai untuk teks isi dan kontrol."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 04",
    title: "Daftar proyek",
    details: [
      "Setiap proyek tampil sebagai satu baris dengan klien, PIC, brief, kategori dan jenis film, target produksi, nilai kontrak, dan jadwal.",
      "Nilai kontrak memakai pemisah ribuan. Target unit menghapus nol di depan."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 03",
    title: "Detail proyek dan tautan langsung",
    details: [
      "Detail proyek memakai tab vertikal dengan daftar yang dapat digulir di ponsel.",
      "Tautan proyek dari browser baru mengarahkan pengguna ke login dan mempertahankan tujuan proyek serta tab Asset."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 02",
    title: "Akun tim dan penugasan",
    details: [
      "HR mencatat personel dan kontrak. Superuser membuat akun ERP dari direktori personel dan mengatur akses proyek.",
      "Project Manager melihat tugas tim pada proyek yang didelegasikan. Akun ERP menampilkan status online, waktu sesi, dan riwayat login."
    ],
    commit: null
  },
  {
    version: "V2.0 · Update 01",
    title: "Login terpusat",
    details: [
      "ERP memakai satu login, pemeriksaan izin modul dan proyek di server, serta penyimpanan sesi di VPS.",
      "Akses anggota tim diperiksa terhadap kontrak aktif. Akses akun Website dibatasi ke modul Website."
    ],
    commit: null
  },
  {
    version: "V2.0 · Phase 2",
    title: "Layout dan dashboard terpusat",
    details: ["Menambahkan sidebar responsif, breadcrumb, ringkasan perusahaan, dan pintasan ke delapan modul. Ruang kerja demo dihapus."],
    commit: "7615c5d"
  },
  {
    version: "V2.0 · Phase 2",
    title: "Routing ERP",
    details: ["Menyatukan struktur rute modul, halaman administrasi, login, dan profil."],
    commit: "dbfeaf8"
  },
  {
    version: "V2.0 · Phase 1",
    title: "Baseline pengembangan",
    details: ["Membuat workspace ERP V2.0 terpisah dan menetapkan baseline Git dari kode aplikasi yang ada."],
    commit: "a324f0a"
  }
];
