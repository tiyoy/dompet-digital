# Catatan Keuangan — Dompet Digital (PWA)

Aplikasi Web **Progressive Web App (PWA)** pengelolaan keuangan pribadi harian, bulanan, dan tahunan yang ringan, cepat, *offline-first*, dan 100% *client-side* tanpa ketergantungan framework frontend.

**Live Demo:** [http://tiyoy.github.io/dompet-digital](http://tiyoy.github.io/dompet-digital)

---

## Fitur Utama

- **Dashboard Ringkas & Real-Time**
  - Kartu saldo utama (*Deep Forest Emerald*) dengan jam digital live.
  - Manajemen multi-dompet (**Tunai**, **Bank**, **E-Wallet**, serta dompet kustom) dengan perhitungan saldo otomatis.
  - Kartu aksi cepat: **Scan Struk**, **Pindah Saldo**, **Tambah Dompet**, dan **Ekspor Backup**.
  - 4 indikator KPI bulanan dan daftar **Aktivitas terakhir** terkelompok per tanggal.
- **Manajemen Transaksi Lengkap (`Harian`, `Mingguan`, `Bulanan`, `Tahunan`)**
  - Pencatatan cepat Pemasukan, Pengeluaran, dan **Pindah Saldo (Transfer)** antar dompet dengan format Rupiah otomatis saat mengetik.
  - Pemilih kalender interaktif (rentang hari & minggu), grid bulan `3×4`, dan grid tahun `3×3`.
  - CRUD lengkap (Tambah, Edit, Duplikasi, Hapus dengan popup konfirmasi), filter pencarian, jenis, dompet, & kategori.
  - Ringkasan statistik periode, *Smart Insight*, ringkasan per dompet, dan bilah horizontal per kategori.
- **Scan Struk Belanja (OCR)**
  - Mendukung foto langsung dari **kamera HP** (`capture="environment"`) maupun **upload gambar** dari penyimpanan/galeri.
  - Pra-pemrosesan gambar berbasis HTML5 Canvas (*grayscale* + peningkatan kontras) dan ekstraksi otomatis total belanja, nama merchant, tanggal, serta saran kategori.
- **Laporan & Visualisasi HTML5 Canvas**
  - Grafik batang **Tren harian** dan diagram donat **Pengeluaran per kategori** berbasis HTML5 Canvas (HiDPI).
  - **Perbandingan Bulan (A vs B)** lengkap dengan tombol tukar, selisih persentase, dan perbandingan per kategori.
  - **Rekap Tahunan 12 Bulan** dengan bilah horizontal pemasukan/pengeluaran serta ekspor laporan ke **CSV** (kompatibel Excel/Google Sheets) dan cetak **PDF**.
- **Backup Otomatis, Pemulihan & Kustomisasi**
  - Penyimpanan lokal 100% di **IndexedDB** (siap untuk 50.000+ transaksi).
  - **Backup Otomatis** (Harian/Mingguan/Bulanan) menggunakan **File System Access API** (dengan *fallback* Blob Download) serta **Auto Restore Point** sekunder di IndexedDB.
  - Ekspor & impor manual `.json` (mendukung format cadangan *Dompet Digital* & *Catatan Keuangan*).
  - Tema **Otomatis / Terang / Gelap** (*flat design* tanpa gradasi, 100% ikon SVG), pilihan **Font Aplikasi** (Sans-serif, Serif, Monospace), pengaturan urutan kategori & dompet, serta **Reset Data** dengan konfirmasi ganda (`HAPUS SEMUA`).
- **Progressive Web App (Offline-First)**
  - Dapat diinstal ke *Home Screen* HP maupun desktop (`manifest.json` mode `standalone`).
  - Service Worker (*Network-First* dengan *cache fallback*) agar aplikasi tetap berjalan normal tanpa koneksi internet.
  - Navigasi responsif: *Left Sidebar* pada desktop dan *Bottom Navigation Bar* 5 slot + tombol `+` di tengah pada layar HP.

---

## Arsitektur & Teknologi (Pure Vanilla Stack)

| Komponen | Teknologi |
| :--- | :--- |
| **Layout & Markup** | HTML5 Semantik |
| **Styling & Tema** | CSS3 (Flexbox, Grid, CSS Custom Properties) — *Strict Flat Colors* |
| **Logika Aplikasi** | Vanilla JavaScript (ES6+ Modules) |
| **Penyimpanan Data** | IndexedDB API |
| **Visualisasi Grafik** | HTML5 Canvas API |
| **Offline & Installable** | Service Worker API, Cache API, Web App Manifest |
| **Backup Lokal** | File System Access API & Blob Download |
| **Scan Struk OCR** | HTML5 Canvas Preprocessing + Tesseract.js v5 (*lazy-loaded on demand*) |

---

## Struktur Folder

```text
dompet-digital/
├── index.html
├── manifest.json
├── sw.js
├── favicon.ico
├── README.md
├── assets/
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon-maskable-512.png
│   └── css/
│       ├── variables.css
│       ├── main.css
│       └── components.css
└── js/
    ├── app.js
    ├── db/
    │   └── db.js
    ├── modules/
    │   ├── ui.js
    │   ├── reports.js
    │   ├── backup.js
    │   └── ocr.js
    └── utils/
        └── constants.js
```

---

## Menjalankan Secara Lokal

Karena aplikasi menggunakan **ES6 Modules** dan **Service Worker**, jalankan melalui server HTTP lokal (bukan langsung membuka `file://`):

```bash
# Menggunakan Python
python -m http.server 8080

# Atau menggunakan Node.js (npx)
npx serve -l 8080
```

Lalu buka **http://localhost:8080** di browser Anda.

---

## Lisensi & Kredit

Dibuat dengan niat baik dan secangkir kopi oleh [Cecep Maulanaツ](https://www.instagram.com/cecep.maulana_/).
