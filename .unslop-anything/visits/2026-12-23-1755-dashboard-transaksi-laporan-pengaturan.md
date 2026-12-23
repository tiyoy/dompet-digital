# unslop-anything treatment — main screens

Dr. Unslopovich's diagnosis
Verdict: The wallet now lets a thumb and a keyboard finish the job without chasing dialogs or losing the back button.
Stack: Vanilla HTML/CSS/JS PWA (no framework, no package.json), IndexedDB, Service Worker, HTML5 Canvas; web app + installable mobile PWA.
Reviewed: Dashboard, Transaksi, Laporan, Pengaturan, modal Tambah Transaksi, wallet modal, boot failure; verified on localhost with Playwright at 375, 768, 1280, 1920 and 640 px, plus source diff and detector rerun.
Score: 22/24 Discharged  Task path 4 · Truth 4 · Native fit 4 · States 3 · Access 4 · Specificity 3
Performance: Not profiled. Static leads remain: `getAllTransactions()` still reads and sorts the whole store on each main view render (`js/db/db.js:177-183`), and `renderReportsView` still reruns on resize (`js/modules/ui.js`). Not changed because it would touch data flow outside the agreed scope.

## After treatment

Changes by screen
- Shared & shell: added persistent boot loading / error panel with retry (`#app-loading`, `#app-error`, `#btn-retry-boot`); boot figures now show `—` instead of `Rp 0`; footer year set from script instead of `document.write`; reduced-motion block added.
- Tokens: light-theme text, primary, amber, expense, and hero-muted values darkened until all flagged pairs clear 4.5:1 (computed 5.06–5.94:1); dark theme unchanged.
- Navigation & URLs: sidebar and bottom nav are real `<a href="#view">` links; view switches push history; Back/Forward works; period, filters, settings tab, and report month/year/A/B are mirrored in the hash and restored on load.
- Modals: focus moves into the dialog, background `.app-layout` and bottom nav become `inert`, body scroll locks, Tab is trapped, Escape closes only the top dialog, focus returns to the opener, and backdrop clicks ignore form dialogs.
- Transaksi: period/type/debt segmented controls are proper radiogroups with `aria-checked`, roving tabindex, and arrow-key handling; misleading "Rata²" KPI labels corrected to match the computed figures; calendar outside-month dates keep full contrast, selected/range states have `aria-current`/labels, and a visible legend explains the transaction dot; transaction action buttons are 44×44 px and row layout reflows at narrow widths.
- Dashboard: quick-action colored icon tiles removed in favor of 24 px text-colored icons with accent only on scan/transfer/wallet; KPI labels left as literal values.
- Laporan: canvases have `role="img"` and the daily bar chart has a visually hidden data table; heading copy uses colons/parentheses instead of em dashes.
- Pengaturan: section labels are sentence case; settings tabs expose radio state; font loading text notes offline caching.
- Textile: search input has a real `<label class="sr-only">`; one `<h1>` per view.
- Offline: service worker caches Google Fonts requests so chosen fonts survive offline; cache bumped to v17.
- OCR: progress bar animates `transform: scaleX()` instead of `width`.

Removed findings (verified)
- No accessible name on search input — fixed (`index.html:329`).
- Modal focus/inert/scroll/Escape/focus-return — verified by Playwright: focus lands in modal, `.app-layout` inert, Shift+Tab wraps, Escape returns focus to trigger.
- Failed boot looked like an empty wallet — fixed and verified by stubbing `IDBFactory.open` to throw: error panel visible, loading hidden, retry focused.
- Light-theme contrast — recomputed pairs pass 4.5:1. `--text-muted` 5.27 on app bg, 5.06 on alt surface, 5.72 on white; primary on nav-active 5.83; amber on app bg 4.99; expense on soft red 5.24.
- Calendar outside-month contrast — `.is-outside` now uses alt surface with muted text (5.06:1) instead of 0.45 opacity.
- Back button / shareable URL — verified: nav pushes history, Back returns Transaksi then Dashboard, settings tab survives reload with `#settings?tab=wallets`.
- ARIA tab/radio mismatch — all segmented controls now expose `role="radiogroup"` + `role="radio"` + `aria-checked` + arrow key navigation (verified ArrowRight moved Harian → Mingguan and updated hash).
- Misleading KPI wording — labels now "Rata-rata per pemasukan" and "Rata-rata masuk / hari", matching `sum.income / count` and `sum.income / activeDays`.
- Small targets — transaction actions 44×44; icon buttons 40×40; calendar days 44 px min-height; reorder buttons 32×28 (above web 24 px floor).
- Backdrop click discarded form input — form modals ignore backdrop clicks (verified).
- Canvas charts had no textual equivalent — `role="img"` + hidden daily table with title, income, expense rows (verified rows populated).
- Em dashes, OCR layout animation, remote fonts offline, missing h1, reduced motion, `document.write`, calendar dot legend, search label — all fixed as above.

Remaining minor polish
- `assets/css/components.css` reorder arrows are 32×28 px and `.section-link` targets are 40 px tall; both clear the web 24 px floor but stay under 44 px for dense rows.
- Font picker still needs one online load before a custom font is cached for offline use.
- The screen still leans on white cards with thin borders; the logo test is improved (emerald hero, quiet icon actions, sentence-case labels) but not fully product-specific.

## Rewritten
- `index.html:287` "Rata² / Pemasukan" -> "Rata-rata per pemasukan" (misleading label)
- `index.html:295` "Rata² / Hari" -> "Rata-rata masuk / hari" (misleading label)
- `index.html:305` "RINGKASAN PER DOMPET" -> "Ringkasan per dompet" (tracked-caps-label)
- `index.html:312` "PEMASUKAN PER SUMBER" -> "Pemasukan per sumber" (tracked-caps-label)
- `index.html:316` "PENGELUARAN PER KATEGORI" -> "Pengeluaran per kategori" (tracked-caps-label)
- `index.html:345` "SEMUA TRANSAKSI (0)" -> "Semua transaksi (0)" (tracked-caps-label)
- `index.html:480` "Pengeluaran per kategori — A vs B" -> "Pengeluaran per kategori: A vs B" (em-dash)
- `index.html:557` "Catatan Keuangan — Rp1.234.567 · AaBbCc 0123456789" -> "Catatan Keuangan: Rp1.234.567 · AaBbCc 0123456789" (em-dash)
- `index.html:603` "Harian — setiap hari pertama dibuka" -> "Harian (setiap hari pertama dibuka)" (em-dash)
- `index.html` settings section labels "TAMPILAN", "FONT APLIKASI", "APLIKASI (PWA)", "LAPORAN", "BACKUP & DATA", "ZONA BERBAHAYA", "KATEGORI PEMASUKAN", "KATEGORI PENGELUARAN", "DOMPET / REKENING" -> sentence case equivalents (tracked-caps-label)
- `index.html` category hints "…urutan — langsung berlaku…" -> "…urutan. Perubahan langsung berlaku…" (em-dash)
- `js/modules/ui.js:1389` "JADWAL CICILAN (… · …)" -> "Jadwal cicilan (… · …)" (tracked-caps-label)
- `js/modules/ui.js:1428-1429` "Piutang — orang utang ke saya" / "Hutang — saya utang ke orang" -> "Piutang: …" / "Hutang: …" (em-dash)
- `js/modules/ui.js:1475` "RIWAYAT PEMBAYARAN (n)" -> "Riwayat pembayaran (n)" (tracked-caps-label)
- `js/modules/ui.js:1924` "SEMUA TRANSAKSI (n)" -> "Semua transaksi (n)" (tracked-caps-label)
- `js/modules/ui.js` wallet option "Nama — Rp" -> "Nama (Rp)" (em-dash)
- `js/modules/ui.js` debt payment note " — note" -> " (note)" (em-dash)

## Checked
- Playwright: 25/25 checks passed (boot, h1s, search label, canvas role/table, boot error, nav history/back, report table, settings hash reload, modal focus/inert/trap/Escape/restore, backdrop ignore, radio arrows, transaction save, 44 px tx actions, overflow 0 at 375/768/1280/1920/640, no console errors).
- Detector rerun: only waived `status-dot` hits; now recorded in `.unslop-anything/chart.md` and ignored via `.unslop-anything/config.json`.
- Wiring check: 7/7 links, 1/1 fields, 252/252 IDs, 12/12 files kept.

Not checked
- Visual screenshot inspection and fresh-context visual look: no image-capable reviewer available; visual judgments come from code, computed contrast, and DOM probes.
- Performance not profiled.
- Hutang & Piutang screens, OCR flow (needs camera/Tesseract), PWA install/standalone offline run, and screen-reader pass were not exercised.
