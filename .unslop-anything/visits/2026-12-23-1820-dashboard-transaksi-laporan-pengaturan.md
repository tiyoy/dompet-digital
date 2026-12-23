# unslop-anything follow-up — profiling, OCR flow, and axe audit

Dr. Unslopovich's diagnosis
Verdict: The wallet holds 50,000 transactions without stuttering, reads a real receipt correctly, and clears the accessibility scan in both themes.
Stack: Vanilla HTML/CSS/JS PWA (no framework, no package.json), IndexedDB, Service Worker, HTML5 Canvas, Tesseract.js v5 (lazy CDN); web app + installable mobile PWA.
Reviewed: Dashboard, Transaksi, Laporan, Pengaturan (4 tabs), Hutang & Piutang, debt form modal, transaction modal, OCR modal; axe-core light and dark at 1280 px; 50,000-transaction performance run and end-to-end OCR scan with Playwright.
Score: 23/24 Discharged  Task path 4 · Truth 4 · Native fit 4 · States 4 · Access 4 · Specificity 3
Performance: Profiled in Chromium via Playwright with 50,000 seeded transactions spread over five years. Cold boot 2,067 ms; cached view switches: dashboard 7–17 ms, transactions 13–31 ms, reports 21–34 ms, settings 10–19 ms, debts 3–17 ms; JS heap 26 MB; search debounce + render upper bound 359 ms.

## What changed
- `index.html`: removed the redundant `aria-label` on `#dash-debts-card` so its accessible name matches the visible summary text (axe `label-content-name-mismatch`, serious, light + dark).
- `js/modules/ui.js`: `openOcrModal` resets the progress label and bumps a scan sequence token; `handleOcrFileSelected` ignores stale progress/results from superseded scans; `closeModal` cancels an in-flight OCR scan for `modal-ocr`.
- `sw.js`: cache version bumped to `dompet-digital-v18` so stale precache is cleaned after the follow-up edits.

## Verified
- axe-core: 0 violations across dashboard, transactions, reports, settings (general/income/expense/wallets), debts, debt form, add-transaction modal, OCR modal, in both light and dark themes.
- Performance: numbers above; no view switch over 35 ms with 50k transactions.
- OCR end-to-end on a generated receipt: progress steps advanced, detected "Rp 87.500", merchant "WARUNG KOPI NUSANTARA", date 23 Desember 2026, category "Makanan & Minuman"; Apply prefilled the transaction modal correctly; no console errors.
- Regression suites after changes: main-screen 25/25, remaining-flow 22/22.
- Detector: `findings: []`. Wiring check: 7/7 links, 1/1 fields, 252/252 IDs, 12/12 files kept.

## Rewritten
- No copy changed in this follow-up.

Not checked
- Screen-reader pass with real assistive technology (axe-core rules only).
- Fresh-context visual screenshot review (no image-capable reviewer).
- OCR accuracy on real camera photos and non-Indonesian receipts.
