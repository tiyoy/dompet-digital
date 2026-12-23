# Chart

Stack: Vanilla HTML/CSS/JS PWA (ES modules, no framework), IndexedDB, Service Worker, HTML5 Canvas
Platforms: Web (desktop browsers + installable mobile PWA)
Visits: on

## Top tasks
1. Catat transaksi (pemasukan, pengeluaran, pindah saldo) dari Dashboard, tombol + di bottom nav, atau layar Transaksi
2. Cek saldo dompet dan aktivitas terakhir di Dashboard
3. Pindah saldo antar dompet

## Users and context
Orang yang mencatat keuangan pribadi harian dan bulanan, sering satu tangan di ponsel; data tersimpan lokal dan aplikasi harus tetap jalan offline.

## Brand
- Color: Deep Forest Emerald (#0F6A49 light, #2ECC8F dark) dari assets/css/variables.css; kartu saldo hero #0E5A3E
- Type: system sans stack (-apple-system, Segoe UI, Roboto, Arial); pilihan font kustom opsional di Pengaturan
- Keep: flat solid colors tanpa gradasi, hero balance card emerald, ikon SVG satu set, copy Bahasa Indonesia
- Style: none

## Accepted
- status-dot: setiap titik adalah penanda pendukung yang berpasangan dengan label teks, atau titik kalender transaksi yang kini punya legenda terlihat dan label aria; diwaivkan oleh reviewer, 2026-12-23
- status-dot (detector rule): diabaikan lewat config.json sesuai waiver di atas

## Off limits
- none
