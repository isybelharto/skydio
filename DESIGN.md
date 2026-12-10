---
version: alpha
name: Skydio Admin
description: Pedoman visual untuk admin landing page Skydio.
colors:
  primary: "#24578D"
  canvas: "#F6F7FA"
  surface: "#FFFFFF"
  ink: "#17263B"
  muted: "#526176"
  line: "#E3E8EF"
  selection: "#EAF3FC"
typography:
  body:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: Inter
    fontSize: 25px
    fontWeight: 650
    lineHeight: 1.3
spacing:
  compact: 8px
  panel: 24px
rounded:
  control: 8px
  panel: 16px
components:
  workspace:
    backgroundColor: "{colors.canvas}"
  editor-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  divider:
    backgroundColor: "{colors.line}"
  selected-row:
    backgroundColor: "{colors.selection}"
  secondary-label:
    textColor: "{colors.muted}"
---

# Skydio Admin

## Overview

Admin Skydio mengelola konten publik, portofolio, dan harga produksi film. Gunakan antarmuka terang dengan hierarki yang jelas untuk pekerjaan sehari-hari.

## Colors

Gunakan putih untuk permukaan kerja dan abu kebiruan untuk latar. Pakai biru untuk fokus, navigasi aktif, dan tindakan utama. Gunakan latar biru muda untuk baris terpilih.

## Typography

Gunakan Inter untuk antarmuka. Teks utama 13 px dan judul halaman 19–25 px. Gunakan angka tabular untuk harga.

## Layout

Pertahankan sidebar navigasi yang bisa ditutup. Di desktop, letakkan daftar blok di kiri dan editor di kanan. Di layar sempit, susun keduanya vertikal. Di Pengaturan harga, kelompokkan pilihan layanan terpisah dari harga dan parameter.

## Elevation & Depth

Gunakan garis pemisah tipis untuk membedakan bagian dalam panel. Gunakan bayangan pada elemen mengambang seperti menu profil.

## Shapes

Gunakan radius 8 px pada kontrol dan sekitar 16 px pada panel utama.

## Components

Gunakan komponen shadcn/ui yang tersedia untuk tab, tombol, dan kolom input. Buat baris konten dapat dipilih lewat keyboard dengan fokus yang terlihat. Letakkan pratinjau di dekat editor dan tindakan publikasi di bagian bawah.

## Do's and Don'ts

- Gunakan label tindakan yang spesifik, seperti “Publikasikan harga”.
- Gunakan gradasi secukupnya pada aksen navigasi atau tindakan utama.
- Hindari kartu bertumpuk, label dekoratif, dan ikon yang mengulang arti teks.
