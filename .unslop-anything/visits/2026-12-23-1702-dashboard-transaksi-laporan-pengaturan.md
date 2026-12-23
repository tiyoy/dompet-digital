# unslop-anything visit — main screens

Dr. Unslopovich's diagnosis
Verdict: A capable wallet whose keyboard users have to chase the dialog through half the page, whose Back button walks out of the app, and whose light-theme labels fade below readable.
Stack: Vanilla HTML/CSS/JS PWA (no framework, no package.json), IndexedDB, Service Worker, HTML5 Canvas; web app + installable mobile PWA. Detector run with `--platform web` on 12 files.
Reviewed: Dashboard, Transaksi, Laporan, Pengaturan, modal Tambah Transaksi. Top tasks: catat transaksi, cek saldo & aktivitas, pindah saldo. Run on localhost with Playwright + DOM probe at 375, 768, 1280, 1920, light/dark, and a 640 px reflow for 200% zoom. Screenshots were captured but this model cannot view images; visual judgments come from code and probe numbers. Hutang & Piutang and OCR were read in code only.
Score: 12/24 Admitted  Task path 3 · Truth 2 · Native fit ~2 · States ~2 · Access ~1 · Specificity ~2
Performance: Not profiled. Static leads: `getAllTransactions()` (js/db/db.js:177-183) reads and sorts the whole store on every Dashboard, Transaksi, and Laporan render (js/modules/ui.js:667, 1612, 1810), while the `month`/`year` indexes are only used by unused helpers (db.js:185-201); with the README's 50.000+ transaction claim this is a suspected jank on view switches. `renderReportsView` also reruns on every resize (ui.js:3360-3365).

Critical
- index.html:316 — search input `#filter-search` has no `<label>`, `aria-label`, or `title` (probe: `noName=1`, `labels=0`); keyboard and screen-reader users hear only "search box". -> Add a real label (`<label class="sr-only" for="filter-search">Cari transaksi</label>` or `aria-label`).
- js/modules/ui.js:2162-2168, 3340-3358 — modals only toggle `.is-open`: no focus move for wallet/category/OCR/edit/confirm dialogs, no focus trap, no `inert`/`aria-hidden` on the background, no scroll lock, no focus restore, and Escape closes every open modal at once. Measured: opening `#btn-open-wallet-modal` leaves focus on the trigger; the first two Tabs land on background controls (`btn-settings-transfer`, footer link) before the dialog; closing leaves focus on `BODY`. -> Use native `<dialog>.showModal()` or implement focus trap + background `inert` + focus return + close only the topmost dialog.
- index.html:97-113, 190-204 + js/app.js:123-126 + js/modules/ui.js:664-703 — the static shell ships "Rp 0" and "0 transaksi"; if DB init fails only a transient toast appears (app.js:125) while zero balances and empty lists remain. A failed load looks like a real empty wallet. -> Hide figures with a loading state until first render; on failure show a persistent, retryable error panel instead of zeros.

Noticeable
- assets/css/variables.css:15,18,29,38,44 — light-theme tokens fail 4.5:1 across many surfaces (probe): `--text-muted #6A7A72` on app bg 4.17, on alt surface 4.01, on white 4.41; active `--color-primary #158059` on `--bg-nav-active #E6F4EE` 4.35; `--hero-muted` on hero 4.41; `--color-amber #D97706` footer link 2.94; `--color-expense #DC2626` on soft red 4.41. Dark theme passed the probe (0 fails). -> Darken `--text-muted` (and the amber/hero-muted/active-nav pair) until each pair clears 4.5:1 in light mode.
- assets/css/components.css:1239-1242 — `.cal-day.is-outside { opacity: .45 }` drops 11 clickable adjacent-month dates to 1.79:1 (light) and 2.14:1 (dark). -> Keep interactive dates at full text contrast (dim only non-interactive cells), and/or disable outside-month cells.
- js/modules/ui.js:442-454 — view switches use `history.replaceState`, so Back never returns to the previous view; measured `history.length` stayed 2 after Dashboard -> Transaksi -> Laporan and Back left the app (`about:blank`). Nav items are `<button>` (index.html:34, 688), not links, so open-in-new-tab is impossible; filter/period/settings-tab state is not in the URL. -> Use `<a href="#...">` + pushState/popstate for views, and mirror shareable filters/tabs in the hash/query.
- index.html:218, 354, 487, 500 — `role="tablist"`/`role="radiogroup"` wrappers contain plain buttons with no `role="tab"`/`role="radio"`, `aria-selected`/`aria-checked`, or arrow-key handling; the active period, theme, and settings tab are invisible to screen readers. -> Add proper roles + state + roving tabindex, or drop the ARIA roles and use `aria-pressed` buttons.
- js/modules/ui.js:1665,1672 + index.html:286-287 — KPI "Rata² / Hari" is `sum.income / activeDays`, not average spending or average per day; the label states a number the code does not compute. -> Rename to "Rata-rata pemasukan / hari aktif" or compute expense per day.
- assets/css/components.css:755-757, 1626-1636 + assets/css/main.css:301-308 — transaction edit/duplicate/delete buttons are 26×26 px with a 2 px gap, delete sits right beside duplicate; section links ("Lihat semua", "Install App", "Ekspor CSV") are 20 px tall; reorder arrows are 26×20 px. Mis-taps on mobile, destructive one included. -> Give row actions >=44 px targets or a single menu; separate delete; enlarge section links and reorder buttons.
- js/modules/ui.js:3344-3348 — tapping the backdrop closes any modal, including the transaction form, and silently discards typed amount/category/note. -> Ignore backdrop close for dirty forms (or confirm); keep it for read-only dialogs.
- assets/css/components.css:32-37, 218-226, 315-324, 702-711, 956-963 + index.html:158-179 — the new-default look: every group is a white card with a 1px gray border, colored icon tiles on quick actions and every wallet/category/transaction row, KPI grids leading every main view, tracked-caps section labels (detector `tracked-caps-label`, used in index.html:296,303,307,335,497,510,548,564,582,635,650,658,666), and hard-coded icon colors `#158059 #2563EB #7C3AED #D97706` inline. Cover the logo and it could be any expense tracker. -> In a `treat`, replace icon tiles/eyebrows with product-specific hierarchy and move the quick-action colors to tokens; confirm the visual-identity change first.
- index.html:421, 434 + js/modules/reports.js:206-361 — charts are canvas drawings with only `aria-label` (no `role="img"`, no fallback content); the daily bar chart has no textual data equivalent for screen readers. -> Add `role="img"` and a visually hidden summary/table for the daily trend.

Minor
- index.html:467, 542, 588 — em dashes in interface copy (`— A vs B`, preview, `Harian — setiap...`) (detector `em-dash`). -> Use comma, colon, or parentheses.
- assets/css/components.css:1696 — OCR progress animates `width` (detector `animate-layout`). -> Animate `transform: scaleX()`.
- js/modules/ui.js:264-273 + sw.js:51-53 — custom fonts load from `fonts.googleapis.com`, and the service worker ignores cross-origin requests, so the chosen font silently falls back offline in an offline-first app. -> Self-host/cache font files or drop the remote font picker.
- index.html (all views) + index.html:421, 434 — no `<h1>` anywhere (probe `h1=0`); canvases lack `role="img"`. -> Add one h1 per active view and `role="img"` on canvases.
- assets/css/*.css — no `prefers-reduced-motion` rule anywhere despite transitions on nearly every control; no keyframes found, so impact is small. -> Add a reduced-motion block that removes transitions/transforms.
- index.html:676-678 — `document.write(new Date().getFullYear())` in the footer. -> Put the year in a normal element set by script.
- assets/css/components.css:1255-1260 + js/modules/ui.js:1562 — the 4 px amber `.cal-dot` marks days with transactions without a legend or accessible label. -> Add a visible hint/legend and label it for AT.

Ask first
- index.html:34, 688 + js/modules/ui.js:452-454 — converting primary nav buttons to `<a href="#view">` and adding history entries changes navigation markup/behavior; needed to fix Back and open-in-new-tab, but confirm first.
- index.html:158-179 + assets/css/components.css:956-963 (and card/icon-tile system) — removing the icon tiles and tracked-caps eyebrows, and tokenizing the quick-action colors, changes visual identity; propose a direction before a `treat`.

Waived
- `status-dot` at components.css:21, 165, 595, 883, 1256 — each is a supporting marker paired with a text label or a presence marker on a calendar day, not decorative filler. No `.unslop-anything/chart.md` exists yet, so this waiver is not recorded; run `chart` to record it.

Worth keeping
- Real `<button>`/`<a>` controls (probe `clickableNonControls=0`), visible `:focus-visible` outline (main.css:42-48), no horizontal overflow at 375/768/1280/1920 or 640 px reflow, zoom not disabled, alt text present, bottom nav + center FAB with safe-area padding, dark theme contrast clean, specific Indonesian empty-state copy with a next action, delete confirmation and double-confirm reset, debounced search, load-more pagination, tabular numerals, real computed figures (no invented stats found; default wallets start at Rp 0).

Not checked
- Visual screenshot inspection: captured at 375/768/1280/1920 in light/dark and 640 px reflow, but this model cannot read images; looks and specificity are estimated from code + probe.
- Performance not profiled; leads listed on the Performance line.
- Keyboard tabbing was tested only for the wallet modal and Back/forward behavior, not every screen; no screen reader was run.
- True 200% browser zoom was approximated with a 640 px layout viewport (overflow 0); text-only scaling at largest OS font was not tested.
- Hutang & Piutang screens, OCR flow (needs camera/Tesseract download), PWA install/standalone offline behavior, and Lighthouse were not exercised.
