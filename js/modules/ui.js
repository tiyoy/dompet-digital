/**
 * UI Controller Module — Full 1:1 Match with Reference Screenshots (1.jpeg - 10.jpeg)
 * Pure Vanilla ES6+, Zero Gradients, Zero Emoji (Inline SVG Only).
 */

import {
  CATEGORY_COLORS,
  CATEGORY_ICON_KEYS,
  DEFAULT_CATEGORIES,
  DEFAULT_WALLETS,
  DEFAULT_WALLET_ID,
  MONTH_NAMES_ID,
  MONTH_SHORT_ID,
  RESET_CONFIRM_KEYWORD,
  WALLET_ICON_KEYS,
  escapeHtml,
  formatCompactRupiah,
  formatDateID,
  formatMonthYearID,
  formatNumberInput,
  formatRelativeDateID,
  formatRupiah,
  generateId,
  getIconSvg,
  parseRupiahInput,
  toLocalDateInput,
  toLocalTimeInput
} from '../utils/constants.js';
import {
  addTransaction,
  clearAllData,
  deleteCategory,
  deleteTransaction,
  deleteWallet,
  getAllCategories,
  getAllTransactions,
  getAllWallets,
  getSetting,
  getTransaction,
  getTransactionsByMonth,
  getTransactionsByYear,
  saveCategory,
  saveWallet,
  setSetting,
  updateTransaction
} from '../db/db.js';
import {
  buildAnnualRecap,
  buildCategoryDistribution,
  buildMonthlyTrend,
  computeSummary,
  computeWalletBalances,
  groupByDay,
  renderBarChart,
  renderDonutChart
} from './reports.js';
import {
  clearBackupDirectory,
  createAutoRestoreSnapshot,
  exportManualJSON,
  exportTransactionsCSV,
  getBackupConfig,
  getRestoreSnapshots,
  getSavedDirectoryHandle,
  importBackupFile,
  pickBackupDirectory,
  restoreFromSnapshot,
  saveBackupConfig,
  supportsFileSystemAccess
} from './backup.js';
import { scanReceiptFile } from './ocr.js';

const VIEWS_ORDER = ['dashboard', 'transactions', 'reports', 'settings'];
const PAGE_SIZE = 60;

const FONT_CONFIGS = {
  system: {
    stack: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    google: null
  },
  // Sans-serif
  'Plus Jakarta Sans': { stack: '"Plus Jakarta Sans", -apple-system, sans-serif', google: 'Plus+Jakarta+Sans:wght@400;500;600;700;800' },
  Inter: { stack: '"Inter", -apple-system, sans-serif', google: 'Inter:wght@400;500;600;700;800' },
  Poppins: { stack: '"Poppins", -apple-system, sans-serif', google: 'Poppins:wght@400;500;600;700;800' },
  Nunito: { stack: '"Nunito", -apple-system, sans-serif', google: 'Nunito:wght@400;500;600;700;800' },
  Roboto: { stack: '"Roboto", -apple-system, sans-serif', google: 'Roboto:wght@400;500;700' },
  Lato: { stack: '"Lato", -apple-system, sans-serif', google: 'Lato:wght@400;700;900' },
  'Work Sans': { stack: '"Work Sans", -apple-system, sans-serif', google: 'Work+Sans:wght@400;500;600;700;800' },
  Outfit: { stack: '"Outfit", -apple-system, sans-serif', google: 'Outfit:wght@400;500;600;700;800' },
  Quicksand: { stack: '"Quicksand", -apple-system, sans-serif', google: 'Quicksand:wght@400;500;600;700' },
  'Space Grotesk': { stack: '"Space Grotesk", -apple-system, sans-serif', google: 'Space+Grotesk:wght@400;500;600;700' },
  // Serif
  Fraunces: { stack: '"Fraunces", Georgia, serif', google: 'Fraunces:wght@400;600;700;800' },
  Merriweather: { stack: '"Merriweather", Georgia, serif', google: 'Merriweather:wght@400;700;900' },
  'Playfair Display': { stack: '"Playfair Display", Georgia, serif', google: 'Playfair+Display:wght@400;600;700;800' },
  'Source Serif 4': { stack: '"Source Serif 4", Georgia, serif', google: 'Source+Serif+4:wght@400;600;700;800' },
  // Monospace
  'JetBrains Mono': { stack: '"JetBrains Mono", ui-monospace, monospace', google: 'JetBrains+Mono:wght@400;500;600;700' },
  'Space Mono': { stack: '"Space Mono", ui-monospace, monospace', google: 'Space+Mono:wght@400;700' }
};

const nowInit = new Date();
const initYear = nowInit.getFullYear();
const initMonth = nowInit.getMonth();
const prevMonthDate = new Date(initYear, initMonth - 1, 1);

function getMondayOfWeek(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  dt.setDate(dt.getDate() + diff);
  return dt;
}

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toLocalDateInput(dt);
}

function daysDiffInclusive(startIso, endIso) {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const sUtc = Date.UTC(sy, sm - 1, sd);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((eUtc - sUtc) / 86400000) + 1);
}

const initTodayIso = toLocalDateInput(nowInit);
const initWeekMonIso = toLocalDateInput(getMondayOfWeek(initTodayIso));

const state = {
  activeView: 'dashboard',
  theme: 'system',
  fontChoice: 'system',
  categories: [],
  categoriesMap: new Map(),
  wallets: [],
  walletsMap: new Map(),
  walletBalances: [],

  // Transaksi view (2.jpeg - 5.jpeg)
  txPeriodMode: 'daily', // 'daily' | 'weekly' | 'monthly' | 'annual'
  txCalYear: initYear,
  txCalMonth: initMonth,
  txRangeStart: initTodayIso,
  txRangeEnd: null,
  txWeekRangeStart: initWeekMonIso,
  txWeekRangeEnd: null,
  txMonthRangeStart: `${initYear}-${String(initMonth + 1).padStart(2, '0')}`,
  txMonthRangeEnd: null,
  txYearRangeStart: initYear,
  txYearRangeEnd: null,
  txYearPageStart: Math.floor(initYear / 9) * 9 - 2,
  filters: {
    search: '',
    type: 'all',
    walletId: 'all',
    categoryId: 'all'
  },
  filteredTransactions: [],
  renderedCount: PAGE_SIZE,

  // Laporan view (6.jpeg)
  repMonthKey: `${initYear}-${String(initMonth + 1).padStart(2, '0')}`,
  repYear: initYear,
  compareMonthA: `${initYear}-${String(initMonth + 1).padStart(2, '0')}`,
  compareMonthB: `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`,
  lastReportTransactions: [],

  // Settings & Modal state (7.jpeg - 10.jpeg)
  settingsTab: 'general', // 'general' | 'income' | 'expense' | 'wallets'
  txModalType: 'expense',
  txModalCategoryId: '',
  newCatIcon: 'coffee',
  newCatColor: CATEGORY_COLORS[0],
  newWalletIcon: 'banknote',
  newWalletColor: '#158059',
  lastOcrResult: null
};

const $ = (id) => document.getElementById(id);

export function showToast(message, variant = 'default') {
  const container = $('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast${variant === 'success' ? ' is-success' : variant === 'error' ? ' is-error' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ==================== Live Hero Clock ==================== */

function startLiveClock() {
  const tick = () => {
    const now = new Date();
    const dateEl = $('hero-live-date');
    const clockEl = $('hero-live-clock');
    if (dateEl) dateEl.textContent = formatDateID(toLocalDateInput(now));
    if (clockEl) {
      const h = String(now.getHours()).padStart(2, '0');
      const m = String(now.getMinutes()).padStart(2, '0');
      const s = String(now.getSeconds()).padStart(2, '0');
      clockEl.textContent = `${h}:${m}:${s}`;
    }
  };
  tick();
  setInterval(tick, 1000);
}

/* ==================== Theme & Font Management ==================== */

export async function initTheme() {
  const [savedTheme, savedFont] = await Promise.all([
    getSetting('theme', 'system'),
    getSetting('font_choice', 'system')
  ]);
  applyTheme(savedTheme, false);
  applyFont(savedFont, false);
}

function applyTheme(theme, persist = true) {
  state.theme = theme;
  if (theme === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
  if (persist) setSetting('theme', theme);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  const sidebarThemeIcon = $('icon-sidebar-theme');
  const sidebarThemeLabel = $('label-sidebar-theme');
  if (sidebarThemeIcon) sidebarThemeIcon.innerHTML = getIconSvg(isDark ? 'sun' : 'moon', 17);
  if (sidebarThemeLabel) sidebarThemeLabel.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeChoice === theme);
  });

  if (state.activeView === 'reports') renderReportsView();
}

function loadGoogleFontIfNeeded(fontKey) {
  const cfg = FONT_CONFIGS[fontKey];
  if (!cfg || !cfg.google) return;
  if (document.querySelector(`link[data-gfont="${CSS.escape(fontKey)}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${cfg.google}&display=swap`;
  link.dataset.gfont = fontKey;
  document.head.appendChild(link);
}

function applyFont(choice, persist = true) {
  state.fontChoice = FONT_CONFIGS[choice] ? choice : 'system';
  loadGoogleFontIfNeeded(state.fontChoice);
  document.documentElement.style.setProperty('--font-sans', FONT_CONFIGS[state.fontChoice].stack);
  const sel = $('setting-font-select');
  if (sel) sel.value = state.fontChoice;
  if (persist) setSetting('font_choice', state.fontChoice);
}

/* ==================== Static SVG Hydration ==================== */

function hydrateStaticIcons() {
  document.querySelectorAll('[data-nav-icon]').forEach((el) => {
    el.innerHTML = getIconSvg(el.dataset.navIcon, 20);
  });

  $('btn-fab-add').innerHTML = getIconSvg('plus', 26);
  $('icon-sidebar-plus').innerHTML = getIconSvg('plus', 18);
  $('icon-sidebar-transfer').innerHTML = getIconSvg('swap', 17);
  $('icon-sidebar-scan').innerHTML = getIconSvg('camera', 17);
  $('icon-dash-install').innerHTML = getIconSvg('download', 15);
  $('icon-settings-install').innerHTML = getIconSvg('download', 16);
  $('icon-qa-scan').innerHTML = getIconSvg('scan', 19);
  $('icon-qa-transfer').innerHTML = getIconSvg('swap', 19);
  $('icon-qa-wallet').innerHTML = getIconSvg('plus', 19);
  $('icon-qa-backup').innerHTML = getIconSvg('download', 19);
  $('icon-tx-scan').innerHTML = getIconSvg('camera', 16);
  $('icon-ocr-camera').innerHTML = getIconSvg('camera', 17);
  $('icon-ocr-upload').innerHTML = getIconSvg('upload', 17);

  $('tx-picker-prev').innerHTML = getIconSvg('chevronLeft', 18);
  $('tx-picker-next').innerHTML = getIconSvg('chevronRight', 18);
  $('icon-search').innerHTML = getIconSvg('search', 16);
  $('btn-compare-swap').innerHTML = getIconSvg('swap', 18);

  // Settings icons
  $('icon-set-month').innerHTML = getIconSvg('fileText', 17);
  $('icon-set-year').innerHTML = getIconSvg('calendar', 17);
  $('icon-set-pdf').innerHTML = getIconSvg('fileText', 17);
  $('icon-set-exp-json').innerHTML = getIconSvg('download', 17);
  $('icon-set-exp-csv').innerHTML = getIconSvg('fileText', 17);
  $('icon-set-imp-json').innerHTML = getIconSvg('upload', 17);
  $('icon-set-trash').innerHTML = getIconSvg('trash', 17);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    if (btn.classList.contains('btn-icon')) {
      btn.innerHTML = getIconSvg('close', 18);
    }
  });
  const confirmCloseBtn = $('btn-confirm-close');
  if (confirmCloseBtn) confirmCloseBtn.innerHTML = getIconSvg('close', 18);
}

/* ==================== Categories & Wallets State ==================== */

export async function refreshCategories() {
  state.categories = await getAllCategories();
  state.categoriesMap = new Map(state.categories.map((c) => [c.id, c]));
  populateFilterCategories();
  renderSettingsCategoryLists();
}

export async function refreshWallets() {
  state.wallets = await getAllWallets();
  state.walletsMap = new Map(state.wallets.map((w) => [w.id, w]));
  populateFilterWallets();
  renderSettingsWallets();
}

function populateFilterCategories() {
  const select = $('filter-category');
  const prev = select.value;
  let html = '<option value="all">Semua Kategori</option>';
  for (const cat of state.categories) {
    html += `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</option>`;
  }
  select.innerHTML = html;
  if (prev && (prev === 'all' || state.categoriesMap.has(prev))) select.value = prev;
}

function populateFilterWallets() {
  const select = $('filter-wallet');
  const prev = select.value;
  let html = '<option value="all">Semua Dompet</option>';
  for (const w of state.wallets) {
    html += `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)}</option>`;
  }
  select.innerHTML = html;
  if (prev && (prev === 'all' || state.walletsMap.has(prev))) select.value = prev;
}

function populateWalletSelects(selectedWalletId = null) {
  const balancesMap = new Map(state.walletBalances.map((w) => [w.id, w.balance]));
  const optionsHtml = state.wallets
    .map((w) => {
      const bal = balancesMap.has(w.id) ? balancesMap.get(w.id) : w.initialBalance || 0;
      return `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)} — ${formatRupiah(bal)}</option>`;
    })
    .join('');

  const txWallet = $('tx-wallet');
  if (txWallet) {
    txWallet.innerHTML = optionsHtml;
    if (selectedWalletId && state.walletsMap.has(selectedWalletId)) txWallet.value = selectedWalletId;
  }

  const transferFrom = $('transfer-from');
  const transferTo = $('transfer-to');
  if (transferFrom && transferTo) {
    transferFrom.innerHTML = optionsHtml;
    transferTo.innerHTML = optionsHtml;
    if (state.wallets.length >= 2) {
      transferFrom.value = state.wallets[0].id;
      transferTo.value = state.wallets[1].id;
    }
  }
}

function renderTxCategoryChips(type, selectedId = null) {
  const container = $('tx-category-chips');
  const filtered = state.categories.filter((c) => c.type === type);
  const targetId =
    selectedId && filtered.some((c) => c.id === selectedId)
      ? selectedId
      : filtered[0]?.id || '';

  state.txModalCategoryId = targetId;
  $('tx-category').value = targetId;

  container.innerHTML = filtered
    .map(
      (cat) => `
      <button type="button" class="cat-chip${cat.id === targetId ? ' is-selected' : ''}" data-select-cat="${escapeHtml(cat.id)}" role="radio" aria-checked="${cat.id === targetId}">
        <span class="cat-chip-dot" style="background-color: ${escapeHtml(cat.color)};"></span>
        <span>${escapeHtml(cat.name)}</span>
      </button>`
    )
    .join('');
}

/* ==================== View Switching & Touch Swipe ==================== */

export function switchView(viewName, { updateUrl = true } = {}) {
  if (!VIEWS_ORDER.includes(viewName)) return;
  state.activeView = viewName;

  try {
    sessionStorage.setItem('dompet_active_view', viewName);
    localStorage.setItem('dompet_active_view', viewName);
  } catch {
    // Ignore storage quota errors
  }

  if (updateUrl && window.location.hash !== `#${viewName}`) {
    window.history.replaceState(null, '', `#${viewName}`);
  }

  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `view-${viewName}`);
  });

  document.querySelectorAll('.sidebar-nav-item, .nav-item').forEach((btn) => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  window.scrollTo({ top: 0, behavior: 'instant' });

  if (viewName === 'dashboard') return renderDashboardView();
  if (viewName === 'transactions') return renderTransactionsView();
  if (viewName === 'reports') return renderReportsView();
  if (viewName === 'settings') return renderSettingsView();
}

export function getSavedInitialView() {
  const hashView = window.location.hash.replace(/^#/, '');
  if (VIEWS_ORDER.includes(hashView)) return hashView;
  try {
    const saved = sessionStorage.getItem('dompet_active_view') || localStorage.getItem('dompet_active_view');
    if (VIEWS_ORDER.includes(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dashboard';
}

export function primeActiveViewShell() {
  const targetView = getSavedInitialView();
  state.activeView = targetView;
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('is-active', sec.id === `view-${targetView}`);
  });
  document.querySelectorAll('.sidebar-nav-item, .nav-item').forEach((btn) => {
    const active = btn.dataset.view === targetView;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

export async function restoreInitialView() {
  const targetView = getSavedInitialView();

  try {
    const savedPeriod = sessionStorage.getItem('dompet_tx_period');
    if (['daily', 'weekly', 'monthly', 'annual'].includes(savedPeriod)) {
      state.txPeriodMode = savedPeriod;
      document.querySelectorAll('[data-tx-period]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.txPeriod === savedPeriod);
      });
    }
    const savedSetTab = sessionStorage.getItem('dompet_settings_tab');
    if (['general', 'income', 'expense', 'wallets'].includes(savedSetTab)) {
      switchSettingsTab(savedSetTab);
    }
  } catch {
    // Ignore storage access errors
  }

  await switchView(targetView);
}

function bindSwipeNavigation() {
  const main = $('app-main');
  let startX = 0;
  let startY = 0;
  let tracking = false;

  main.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    if (e.target.closest('input, select, textarea, .table-wrap, canvas')) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    tracking = true;
  }, { passive: true });

  main.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) < 65 || Math.abs(dy) > 55) return;

    const idx = VIEWS_ORDER.indexOf(state.activeView);
    if (dx < 0 && idx < VIEWS_ORDER.length - 1) switchView(VIEWS_ORDER[idx + 1]);
    else if (dx > 0 && idx > 0) switchView(VIEWS_ORDER[idx - 1]);
  }, { passive: true });
}

/* ==================== Shared Unified Date-Group Renderer ==================== */

function renderGroupedTransactionCards(transactions, containerEl, emptyDesc, showSplitDayTotals = false) {
  if (!transactions || transactions.length === 0) {
    containerEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${getIconSvg('wallet', 22)}</div>
        <div class="empty-state-title">Belum ada transaksi</div>
        <div class="empty-state-desc">${escapeHtml(emptyDesc)}</div>
      </div>`;
    return;
  }

  const groups = groupByDay(transactions);
  const editSvg = getIconSvg('edit', 14);
  const copySvg = getIconSvg('copy', 14);
  const trashSvg = getIconSvg('trash', 14);

  let html = '';
  for (const grp of groups) {
    let rightHeaderHtml = '';
    if (showSplitDayTotals) {
      const incPart = grp.income > 0 ? `<span class="text-income tabular-nums">+${formatRupiah(grp.income)}</span>` : '';
      const expPart = grp.expense > 0 ? `<span class="text-expense tabular-nums">−${formatRupiah(grp.expense)}</span>` : '';
      rightHeaderHtml = `<div class="wallet-summary-vals">${incPart}${expPart}</div>`;
    } else {
      const net = grp.income - grp.expense;
      const netSign = net > 0 ? '+ ' : net < 0 ? '− ' : '';
      const netClass = net > 0 ? 'text-income' : net < 0 ? 'text-expense' : '';
      rightHeaderHtml = `<span class="day-net tabular-nums ${netClass}">${netSign}${formatRupiah(Math.abs(net))}</span>`;
    }

    html += `<div class="day-group">
      <div class="day-header">
        <span class="day-date">${escapeHtml(formatRelativeDateID(grp.date))}</span>
        ${rightHeaderHtml}
      </div>
      <div class="day-card">`;

    for (const tx of grp.items) {
      const fromWalletName = state.walletsMap.get(tx.walletId)?.name || 'Tunai';

      if (tx.type === 'transfer') {
        const toWalletName = state.walletsMap.get(tx.toWalletId)?.name || 'Dompet';
        const titleText = tx.note || `Transfer ke ${toWalletName}`;
        const metaText = `${fromWalletName} → ${toWalletName} · ${tx.time || '00:00'}`;

        html += `
          <article class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
            <div class="tx-icon" style="background-color: #D97706;">
              ${getIconSvg('swap', 18)}
            </div>
            <div class="tx-body">
              <div class="tx-title-wrap">
                <span class="tx-title">${escapeHtml(titleText)}</span>
                <span class="badge-transfer">Transfer</span>
              </div>
              <div class="tx-meta">${escapeHtml(metaText)}</div>
            </div>
            <div class="tx-right">
              <span class="tx-amount tabular-nums text-transfer">${formatRupiah(tx.amount)}</span>
              <div class="tx-actions">
                <span class="tx-wallet-tag">transfer</span>
                <button type="button" class="tx-action-btn is-delete" data-action="delete" data-id="${escapeHtml(tx.id)}" title="Hapus" aria-label="Hapus transfer">${trashSvg}</button>
              </div>
            </div>
          </article>`;
        continue;
      }

      const cat = state.categoriesMap.get(tx.categoryId) || { name: 'Lainnya', icon: 'tag', color: '#475569' };
      const isInc = tx.type === 'income';
      const sign = isInc ? '+ ' : '− ';
      const amountClass = isInc ? 'text-income' : 'text-expense';
      const titleText = tx.note ? tx.note : cat.name;
      const metaText = `${cat.name} · ${fromWalletName} · ${tx.time || '00:00'}`;

      html += `
        <article class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
          <div class="tx-icon" style="background-color: ${escapeHtml(cat.color)};">
            ${getIconSvg(cat.icon, 18)}
          </div>
          <div class="tx-body">
            <div class="tx-title">${escapeHtml(titleText)}</div>
            <div class="tx-meta">${escapeHtml(metaText)}</div>
          </div>
          <div class="tx-right">
            <span class="tx-amount tabular-nums ${amountClass}">${sign}${formatRupiah(tx.amount)}</span>
            <div class="tx-actions">
              <span class="tx-wallet-tag">${escapeHtml(fromWalletName)}</span>
              <button type="button" class="tx-action-btn" data-action="edit" data-id="${escapeHtml(tx.id)}" title="Edit" aria-label="Edit transaksi">${editSvg}</button>
              <button type="button" class="tx-action-btn" data-action="duplicate" data-id="${escapeHtml(tx.id)}" title="Duplikasi" aria-label="Duplikasi transaksi">${copySvg}</button>
              <button type="button" class="tx-action-btn is-delete" data-action="delete" data-id="${escapeHtml(tx.id)}" title="Hapus" aria-label="Hapus transaksi">${trashSvg}</button>
            </div>
          </div>
        </article>`;
    }

    html += '</div></div>';
  }

  containerEl.innerHTML = html;
}

/* ==================== Dashboard View (1.jpeg) ==================== */

export async function renderDashboardView() {
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const allTx = await getAllTransactions();
  const monthTx = allTx.filter((t) => t.month === currentMonthKey);

  state.walletBalances = computeWalletBalances(state.wallets, allTx);
  const totalBalance = state.walletBalances.reduce((acc, w) => acc + w.balance, 0);
  const monthSummary = computeSummary(monthTx);

  $('dash-total-balance').textContent = formatRupiah(totalBalance);
  const walletNamesList = state.wallets.map((w) => w.name).join(' · ');
  $('dash-hero-subtitle').textContent = `${state.wallets.length} dompet · ${walletNamesList}`;
  $('dash-month-income').textContent = formatRupiah(monthSummary.income);
  $('dash-month-expense').textContent = formatRupiah(monthSummary.expense);

  renderDashboardWalletsGrid();

  const dayOfMonth = Math.max(1, now.getDate());
  const avgDailyExpense = Math.round(monthSummary.expense / dayOfMonth);
  let maxExpense = 0;
  for (const tx of monthTx) {
    if (tx.type === 'expense' && tx.amount > maxExpense) maxExpense = tx.amount;
  }

  $('kpi-month-count').textContent = monthSummary.count.toLocaleString('id-ID');
  $('kpi-avg-daily').textContent = formatRupiah(avgDailyExpense);
  $('kpi-max-expense').textContent = formatRupiah(maxExpense);

  const monthNetEl = $('kpi-month-net');
  const netSign = monthSummary.net > 0 ? '+ ' : monthSummary.net < 0 ? '− ' : '';
  monthNetEl.textContent = `${netSign}${formatRupiah(Math.abs(monthSummary.net))}`;
  monthNetEl.className = `kpi-value tabular-nums ${monthSummary.net >= 0 ? 'text-income' : 'text-expense'}`;

  renderGroupedTransactionCards(
    allTx.slice(0, 15),
    $('dash-recent-container'),
    'Tekan tombol + untuk mencatat pemasukan atau pengeluaran pertama Anda.'
  );
}

function renderDashboardWalletsGrid() {
  const container = $('dash-wallets-grid');
  if (!container) return;

  container.innerHTML = state.walletBalances
    .map((w) => {
      const isNeg = w.balance < 0;
      const balText = isNeg ? `− ${formatRupiah(Math.abs(w.balance))}` : formatRupiah(w.balance);
      return `
        <button type="button" class="wallet-card" data-open-wallet="${escapeHtml(w.id)}">
          <span class="wallet-icon-badge" style="background-color: ${escapeHtml(w.color)};">
            ${getIconSvg(w.icon, 20)}
          </span>
          <span class="wallet-card-body">
            <span class="wallet-name">${escapeHtml(w.name)}</span>
            <span class="wallet-meta">${escapeHtml(w.kind)} · ${w.txCount} transaksi</span>
            <span class="wallet-balance tabular-nums${isNeg ? ' is-negative' : ''}">${balText}</span>
          </span>
        </button>`;
    })
    .join('');
}

/* ==================== Transaksi View (2.jpeg - 5.jpeg) ==================== */

function getTxPeriodInfo() {
  if (state.txPeriodMode === 'daily') {
    const start = state.txRangeStart;
    const end = state.txRangeEnd && state.txRangeEnd >= start ? state.txRangeEnd : start;
    const numDays = daysDiffInclusive(start, end);
    const prevEnd = addDaysIso(start, -1);
    const prevStart = addDaysIso(start, -numDays);
    const label = start === end ? formatDateID(start) : `${formatDateID(start)} – ${formatDateID(end)}`;
    return {
      start,
      end,
      prevStart,
      prevEnd,
      prevUnit: start === end ? 'kemarin' : 'periode lalu',
      label
    };
  }

  if (state.txPeriodMode === 'weekly') {
    const startMon = state.txWeekRangeStart;
    const endMon = state.txWeekRangeEnd && state.txWeekRangeEnd >= startMon ? state.txWeekRangeEnd : startMon;
    const start = startMon;
    const end = addDaysIso(endMon, 6);
    const numDays = daysDiffInclusive(start, end);
    const prevEnd = addDaysIso(start, -1);
    const prevStart = addDaysIso(start, -numDays);

    const [sy, sm, sd] = start.split('-').map(Number);
    const [ey, em, ed] = end.split('-').map(Number);
    const sYearPart = sy !== ey ? ` ${sy}` : '';
    const label = `${sd} ${MONTH_SHORT_ID[sm - 1]}${sYearPart} – ${ed} ${MONTH_SHORT_ID[em - 1]} ${ey}`;

    return {
      start,
      end,
      prevStart,
      prevEnd,
      prevUnit: startMon === endMon ? 'minggu lalu' : 'periode lalu',
      label
    };
  }

  if (state.txPeriodMode === 'annual') {
    const startY = state.txYearRangeStart;
    const endY = state.txYearRangeEnd && state.txYearRangeEnd >= startY ? state.txYearRangeEnd : startY;
    const span = endY - startY + 1;
    return {
      start: `${startY}-01-01`,
      end: `${endY}-12-31`,
      prevStart: `${startY - span}-01-01`,
      prevEnd: `${startY - 1}-12-31`,
      prevUnit: startY === endY ? 'tahun lalu' : 'periode lalu',
      label: startY === endY ? `Tahun ${startY}` : `Tahun ${startY} – ${endY}`
    };
  }

  // Monthly
  const startKey = state.txMonthRangeStart;
  const endKey = state.txMonthRangeEnd && state.txMonthRangeEnd >= startKey ? state.txMonthRangeEnd : startKey;
  const [sy, sm] = startKey.split('-').map(Number);
  const [ey, em] = endKey.split('-').map(Number);
  const lastDay = new Date(ey, em, 0).getDate();

  const monthCount = (ey - sy) * 12 + (em - sm) + 1;
  const prevStartDt = new Date(sy, sm - 1 - monthCount, 1);
  const prevEndDt = new Date(sy, sm - 1, 0);

  const label =
    startKey === endKey
      ? formatMonthYearID(sy, sm - 1)
      : `${formatMonthYearID(sy, sm - 1)} – ${formatMonthYearID(ey, em - 1)}`;

  return {
    start: `${startKey}-01`,
    end: `${endKey}-${String(lastDay).padStart(2, '0')}`,
    prevStart: toLocalDateInput(prevStartDt),
    prevEnd: toLocalDateInput(prevEndDt),
    prevUnit: startKey === endKey ? 'bulan lalu' : 'periode lalu',
    label
  };
}

function renderTxPeriodPicker(txDatesSet) {
  const titleEl = $('tx-picker-title');
  const bodyEl = $('tx-picker-body');
  const hintEl = $('tx-picker-hint');

  if (state.txPeriodMode === 'daily' || state.txPeriodMode === 'weekly') {
    titleEl.textContent = formatMonthYearID(state.txCalYear, state.txCalMonth);
    hintEl.textContent =
      state.txPeriodMode === 'daily'
        ? 'Ketuk tanggal awal lalu tanggal akhir untuk memilih rentang beberapa hari; ketukan berikutnya memulai rentang baru.'
        : 'Ketuk tanggal untuk memilih minggunya (Senin–Minggu). Ketuk minggu awal lalu minggu akhir untuk memilih rentang beberapa minggu; ketukan berikutnya memulai rentang baru.';

    const firstDay = new Date(state.txCalYear, state.txCalMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const gridStart = new Date(state.txCalYear, state.txCalMonth, 1 - startOffset);

    const period = getTxPeriodInfo();
    let html = '<div class="cal-weekdays"><span>SEN</span><span>SEL</span><span>RAB</span><span>KAM</span><span>JUM</span><span>SAB</span><span>MIN</span></div>';
    html += '<div class="cal-days-grid">';

    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + i);
      const iso = toLocalDateInput(cellDate);
      const isOutside = cellDate.getMonth() !== state.txCalMonth;
      const hasTx = txDatesSet.has(iso);

      let cls = 'cal-day';
      if (isOutside) cls += ' is-outside';
      if (iso === period.start || iso === period.end) {
        cls += ' is-selected';
      } else if (iso > period.start && iso < period.end) {
        cls += ' is-in-range';
      }

      html += `<button type="button" class="${cls}" data-pick-date="${iso}">
        <span>${cellDate.getDate()}</span>
        ${hasTx ? '<span class="cal-dot"></span>' : '<span style="height:4px;"></span>'}
      </button>`;
    }

    html += '</div>';
    bodyEl.innerHTML = html;
    return;
  }

  if (state.txPeriodMode === 'monthly') {
    const startKey = state.txMonthRangeStart;
    const endKey = state.txMonthRangeEnd && state.txMonthRangeEnd >= startKey ? state.txMonthRangeEnd : startKey;
    titleEl.textContent = String(state.txCalYear);
    hintEl.textContent = 'Ketuk bulan awal lalu bulan akhir untuk memilih rentang beberapa bulan; ketukan berikutnya memulai rentang baru.';
    let html = '<div class="grid-picker-3">';
    for (let m = 0; m < 12; m++) {
      const key = `${state.txCalYear}-${String(m + 1).padStart(2, '0')}`;
      let cls = 'grid-picker-btn';
      if (key === startKey || key === endKey) cls += ' is-active';
      else if (key > startKey && key < endKey) cls += ' is-in-range';
      html += `<button type="button" class="${cls}" data-pick-month="${key}">${MONTH_SHORT_ID[m]}</button>`;
    }
    html += '</div>';
    bodyEl.innerHTML = html;
    return;
  }

  // Annual (3x3 year grid)
  const startY = state.txYearPageStart;
  const selStartY = state.txYearRangeStart;
  const selEndY = state.txYearRangeEnd && state.txYearRangeEnd >= selStartY ? state.txYearRangeEnd : selStartY;
  titleEl.textContent = `${startY} – ${startY + 8}`;
  hintEl.textContent = 'Ketuk tahun awal lalu tahun akhir untuk memilih rentang beberapa tahun; ketukan berikutnya memulai rentang baru.';
  let html = '<div class="grid-picker-3">';
  for (let y = startY; y < startY + 9; y++) {
    let cls = 'grid-picker-btn';
    if (y === selStartY || y === selEndY) cls += ' is-active';
    else if (y > selStartY && y < selEndY) cls += ' is-in-range';
    html += `<button type="button" class="${cls}" data-pick-year="${y}">${y}</button>`;
  }
  html += '</div>';
  bodyEl.innerHTML = html;
}

function hasActiveFilters() {
  const f = state.filters;
  return Boolean(f.search || f.type !== 'all' || f.walletId !== 'all' || f.categoryId !== 'all');
}

export async function renderTransactionsView() {
  const allTx = await getAllTransactions();
  state.walletBalances = computeWalletBalances(state.wallets, allTx);
  const txDatesSet = new Set(allTx.map((t) => t.date));

  renderTxPeriodPicker(txDatesSet);

  const period = getTxPeriodInfo();
  $('tx-period-label').textContent = period.label;

  const periodTx = allTx.filter((tx) => tx.date >= period.start && tx.date <= period.end);
  const prevTx = allTx.filter((tx) => tx.date >= period.prevStart && tx.date <= period.prevEnd);

  const q = state.filters.search.trim().toLowerCase();
  const filtered = periodTx.filter((tx) => {
    if (state.filters.type !== 'all' && tx.type !== state.filters.type) return false;
    if (state.filters.walletId !== 'all') {
      const txW = tx.walletId || DEFAULT_WALLET_ID;
      if (txW !== state.filters.walletId && tx.toWalletId !== state.filters.walletId) return false;
    }
    if (state.filters.categoryId !== 'all' && tx.categoryId !== state.filters.categoryId) return false;
    if (q) {
      const catName = (state.categoriesMap.get(tx.categoryId)?.name || '').toLowerCase();
      const wName = (state.walletsMap.get(tx.walletId)?.name || '').toLowerCase();
      const note = (tx.note || '').toLowerCase();
      if (!note.includes(q) && !catName.includes(q) && !wName.includes(q)) return false;
    }
    return true;
  });

  const sum = computeSummary(filtered);
  const prevSum = computeSummary(prevTx);

  // Hero Card
  const netSign = sum.net > 0 ? '' : sum.net < 0 ? '− ' : '';
  $('tx-period-net').textContent = `${netSign}${formatRupiah(Math.abs(sum.net))}`;
  $('tx-period-income').textContent = formatRupiah(sum.income);
  $('tx-period-expense').textContent = formatRupiah(sum.expense);

  const deltaEl = $('tx-period-delta');
  if (prevSum.net !== 0) {
    const pct = Math.round(((sum.net - prevSum.net) / Math.abs(prevSum.net)) * 100);
    const arrow = pct >= 0 ? '▲' : '▼';
    deltaEl.textContent = `${arrow} ${Math.abs(pct)}% dari ${period.prevUnit}`;
    deltaEl.className = `hero-delta ${pct >= 0 ? 'is-up' : 'is-down'}`;
  } else {
    deltaEl.textContent = '';
  }

  // 6-Box Stats Grid
  const incItems = filtered.filter((t) => t.type === 'income');
  const activeDaysSet = new Set(filtered.map((t) => t.date));
  const activeDays = activeDaysSet.size;
  const avgInc = incItems.length > 0 ? Math.round(sum.income / incItems.length) : 0;
  const avgPerDay = activeDays > 0 ? Math.round(sum.income / activeDays) : 0;

  $('tx-stat-income').textContent = formatRupiah(sum.income);
  $('tx-stat-expense').textContent = formatRupiah(sum.expense);
  $('tx-stat-inc-count').textContent = `${incItems.length}x`;
  $('tx-stat-avg-inc').textContent = formatRupiah(avgInc);
  $('tx-stat-active-days').textContent = `${activeDays} hari`;
  $('tx-stat-avg-day').textContent = formatRupiah(avgPerDay);

  // Breakdowns & Smart Insight
  const incDist = buildCategoryDistribution(filtered, state.categoriesMap, 'income');
  const expDist = buildCategoryDistribution(filtered, state.categoriesMap, 'expense');

  const insightEl = $('tx-insight-banner');
  const insightParts = [];
  if (incDist.items.length > 0) {
    const topI = incDist.items[0];
    insightParts.push(`Kamu paling banyak dapat dari <strong>${escapeHtml(topI.name)}</strong> (${Math.round(topI.pct)}%).`);
  }
  if (expDist.items.length > 0) {
    const topE = expDist.items[0];
    insightParts.push(`Pengeluaran terbesar di <strong>${escapeHtml(topE.name)}</strong>.`);
  }
  if (insightParts.length > 0) {
    insightEl.innerHTML = insightParts.join(' ');
    insightEl.hidden = false;
  } else {
    insightEl.hidden = true;
  }

  // Ringkasan Per Dompet
  const wTotals = new Map();
  for (const tx of filtered) {
    if (tx.type === 'transfer') continue;
    const wid = tx.walletId || DEFAULT_WALLET_ID;
    const entry = wTotals.get(wid) || { income: 0, expense: 0 };
    if (tx.type === 'income') entry.income += tx.amount;
    else if (tx.type === 'expense') entry.expense += tx.amount;
    wTotals.set(wid, entry);
  }
  const wWrap = $('tx-wallet-summary-wrap');
  if (wTotals.size > 0) {
    wWrap.hidden = false;
    $('tx-wallet-summary-card').innerHTML = Array.from(wTotals.entries())
      .map(([wid, val]) => {
        const w = state.walletsMap.get(wid) || { name: 'Tunai', color: '#158059' };
        return `<div class="wallet-summary-row">
          <span class="legend-left"><span class="legend-swatch" style="background-color:${escapeHtml(w.color)};"></span><strong>${escapeHtml(w.name)}</strong></span>
          <span class="wallet-summary-vals tabular-nums">
            ${val.income > 0 ? `<span class="text-income">+${formatRupiah(val.income)}</span>` : ''}
            ${val.expense > 0 ? `<span class="text-expense">−${formatRupiah(val.expense)}</span>` : ''}
          </span>
        </div>`;
      })
      .join('');
  } else {
    wWrap.hidden = true;
  }

  // Pemasukan per Sumber & Pengeluaran per Kategori
  renderHorizontalBreakdown(incDist.items, $('tx-inc-breakdown-wrap'), $('tx-inc-breakdown'));
  renderHorizontalBreakdown(expDist.items, $('tx-exp-breakdown-wrap'), $('tx-exp-breakdown'));

  state.filteredTransactions = filtered;
  state.renderedCount = PAGE_SIZE;

  $('tx-count-label').textContent = `SEMUA TRANSAKSI (${filtered.length.toLocaleString('id-ID')})`;
  $('btn-reset-filter').hidden = !hasActiveFilters();
  renderTransactionsSlice();
}

function renderHorizontalBreakdown(items, wrapEl, bodyEl) {
  if (!items || items.length === 0) {
    wrapEl.hidden = true;
    return;
  }
  wrapEl.hidden = false;
  const maxVal = Math.max(1, items[0].amount);
  bodyEl.innerHTML = items
    .map((item) => {
      const widthPct = Math.max(4, Math.round((item.amount / maxVal) * 100));
      return `<div class="breakdown-row">
        <span class="breakdown-label"><span class="legend-swatch" style="background-color:${escapeHtml(item.color)};"></span>${escapeHtml(item.name)}</span>
        <div class="breakdown-track"><div class="breakdown-fill" style="width:${widthPct}%; background-color:${escapeHtml(item.color)};"></div></div>
        <span class="breakdown-val tabular-nums">${formatRupiah(item.amount)}</span>
      </div>`;
    })
    .join('');
}

function renderTransactionsSlice() {
  const slice = state.filteredTransactions.slice(0, state.renderedCount);
  renderGroupedTransactionCards(
    slice,
    $('tx-list-container'),
    'Tidak ada transaksi pada periode atau filter yang dipilih.',
    true
  );

  const loadMoreBtn = $('btn-load-more');
  const remaining = state.filteredTransactions.length - slice.length;
  loadMoreBtn.hidden = remaining <= 0;
  if (remaining > 0) loadMoreBtn.textContent = `Muat Lebih Banyak (${remaining} tersisa)`;
}

/* ==================== Reports View (6.jpeg) ==================== */

function populateReportSelectors(allTx) {
  const monthKeys = new Set([state.repMonthKey, state.compareMonthA, state.compareMonthB]);
  const years = new Set([initYear, state.repYear]);

  // Always include last 12 months
  for (let i = 0; i < 12; i++) {
    const d = new Date(initYear, initMonth - i, 1);
    monthKeys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    years.add(d.getFullYear());
  }
  for (const tx of allTx) {
    if (tx.month) monthKeys.add(tx.month);
    if (tx.year) years.add(Number(tx.year));
  }

  const sortedMonths = Array.from(monthKeys).sort().reverse();
  const monthOptions = sortedMonths
    .map((key) => {
      const [y, m] = key.split('-').map(Number);
      return `<option value="${key}">${formatMonthYearID(y, m - 1)}</option>`;
    })
    .join('');

  $('rep-month-select').innerHTML = monthOptions;
  $('rep-month-select').value = state.repMonthKey;

  $('compare-month-a').innerHTML = monthOptions;
  $('compare-month-a').value = state.compareMonthA;

  $('compare-month-b').innerHTML = monthOptions;
  $('compare-month-b').value = state.compareMonthB;

  const sortedYears = Array.from(years).sort((a, b) => b - a);
  $('rep-year-select').innerHTML = sortedYears.map((y) => `<option value="${y}">${y}</option>`).join('');
  $('rep-year-select').value = String(state.repYear);
}

export async function renderReportsView() {
  const allTx = await getAllTransactions();
  populateReportSelectors(allTx);

  const [repY, repM] = state.repMonthKey.split('-').map(Number);
  const monthTx = allTx.filter((t) => t.month === state.repMonthKey);
  state.lastReportTransactions = monthTx;

  const summary = computeSummary(monthTx);
  $('rep-income').textContent = formatRupiah(summary.income);
  $('rep-expense').textContent = formatRupiah(summary.expense);
  $('rep-count').textContent = summary.count.toLocaleString('id-ID');

  const netEl = $('rep-net');
  const netSign = summary.net > 0 ? '+ ' : summary.net < 0 ? '− ' : '';
  netEl.textContent = `${netSign}${formatRupiah(Math.abs(summary.net))}`;
  netEl.className = `kpi-value tabular-nums ${summary.net >= 0 ? 'text-income' : 'text-expense'}`;

  // Daily Bar Chart
  const trend = buildMonthlyTrend(monthTx, repY, repM - 1, 'daily');
  renderBarChart($('canvas-bar-chart'), trend.labels, trend.income, trend.expense);

  // Expense Donut Chart
  const dist = buildCategoryDistribution(monthTx, state.categoriesMap, 'expense');
  renderDonutChart($('canvas-donut-chart'), dist.items, dist.total, 'TOTAL KELUAR');
  renderDonutLegend(dist.items);

  // Month Comparison (A vs B)
  renderMonthComparison(allTx);

  // Annual Horizontal Bar Recap (12 months)
  $('annual-recap-title').textContent = `Rekap tahun ${state.repYear}`;
  const yearTx = allTx.filter((t) => t.year === String(state.repYear));
  const annual = buildAnnualRecap(yearTx, state.repYear);
  renderAnnualHorizontalRecap(annual, state.repYear);
}

function renderDonutLegend(items) {
  const legend = $('donut-legend');
  if (items.length === 0) {
    legend.innerHTML = '<p class="section-subtitle" style="text-align:center;">Belum ada pengeluaran pada bulan ini.</p>';
    return;
  }
  legend.innerHTML = items
    .map(
      (item) => `
      <div class="legend-item">
        <div class="legend-left">
          <span class="legend-swatch" style="background-color: ${escapeHtml(item.color)};"></span>
          <span class="legend-name">${escapeHtml(item.name)}</span>
        </div>
        <div class="legend-right tabular-nums">
          <span>${formatRupiah(item.amount)}</span>
          <span class="legend-pct">${item.pct.toFixed(0)}%</span>
        </div>
      </div>`
    )
    .join('');
}

function renderMonthComparison(allTx) {
  const txA = allTx.filter((t) => t.month === state.compareMonthA);
  const txB = allTx.filter((t) => t.month === state.compareMonthB);
  const sumA = computeSummary(txA);
  const sumB = computeSummary(txB);

  const [ya, ma] = state.compareMonthA.split('-').map(Number);
  const [yb, mb] = state.compareMonthB.split('-').map(Number);
  const labelA = formatMonthYearID(ya, ma - 1);
  const labelB = formatMonthYearID(yb, mb - 1);
  const shortA = `${MONTH_SHORT_ID[ma - 1]} ${ya}`;
  const shortB = `${MONTH_SHORT_ID[mb - 1]} ${yb}`;

  const metrics = [
    { name: 'Pemasukan', a: sumA.income, b: sumB.income, fmt: formatRupiah, higherIsGood: true },
    { name: 'Pengeluaran', a: sumA.expense, b: sumB.expense, fmt: formatRupiah, higherIsGood: false },
    { name: 'Saldo bersih', a: sumA.net, b: sumB.net, fmt: formatRupiah, higherIsGood: true },
    { name: 'Jumlah transaksi', a: sumA.count, b: sumB.count, fmt: (v) => String(v), higherIsGood: null }
  ];

  let html = `<div style="display:flex; flex-direction:column; gap:4px; margin-bottom:10px; font-size:0.8rem;">
    <span class="legend-left"><span class="legend-swatch" style="background-color:var(--color-income);"></span><strong>${escapeHtml(labelA)}</strong> <span class="section-subtitle">(Bulan A)</span></span>
    <span class="legend-left"><span class="legend-swatch" style="background-color:var(--color-amber);"></span><strong>${escapeHtml(labelB)}</strong> <span class="section-subtitle">(Bulan B)</span></span>
  </div>`;

  for (const m of metrics) {
    const diff = m.a - m.b;
    const pctText = m.b !== 0 ? ` (${diff >= 0 ? '+' : ''}${Math.round((diff / Math.abs(m.b)) * 100)}%)` : '';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '•';
    let pillCls = 'is-neutral';
    if (diff !== 0 && m.higherIsGood !== null) {
      pillCls = (diff > 0) === m.higherIsGood ? 'is-good' : 'is-bad';
    }
    const maxV = Math.max(1, Math.abs(m.a), Math.abs(m.b));
    const wA = Math.round((Math.abs(m.a) / maxV) * 100);
    const wB = Math.round((Math.abs(m.b) / maxV) * 100);

    html += `<div class="compare-metric">
      <div class="compare-metric-head">
        <span class="section-subtitle">${m.name}</span>
        <span class="compare-delta-pill ${pillCls} tabular-nums">${arrow} ${m.fmt(Math.abs(diff))}${pctText}</span>
      </div>
      <div class="compare-vals tabular-nums">
        <div><div class="section-subtitle">${escapeHtml(shortA)}</div>${m.fmt(m.a)}</div>
        <div><div class="section-subtitle">${escapeHtml(shortB)}</div>${m.fmt(m.b)}</div>
      </div>
      <div class="compare-bars">
        <div class="compare-bar-track"><div class="compare-bar-a" style="width:${wA}%;"></div></div>
        <div class="compare-bar-track"><div class="compare-bar-b" style="width:${wB}%;"></div></div>
      </div>
    </div>`;
  }

  const netDiff = sumA.net - sumB.net;
  const summarySentence =
    netDiff === 0
      ? `Saldo bersih ${labelA} sama dengan ${labelB}.`
      : `Saldo bersih ${labelA} lebih ${netDiff > 0 ? 'besar' : 'kecil'} ${formatRupiah(Math.abs(netDiff))} dibanding ${labelB}.`;
  html += `<div class="font-preview-box" style="margin-top:10px; font-size:0.8rem;">${escapeHtml(summarySentence)}</div>`;
  $('compare-metrics-card').innerHTML = html;

  // Category A vs B comparison
  const distA = buildCategoryDistribution(txA, state.categoriesMap, 'expense');
  const distB = buildCategoryDistribution(txB, state.categoriesMap, 'expense');
  const catIds = new Set([...distA.items.map((i) => i.categoryId), ...distB.items.map((i) => i.categoryId)]);
  const mapA = new Map(distA.items.map((i) => [i.categoryId, i.amount]));
  const mapB = new Map(distB.items.map((i) => [i.categoryId, i.amount]));

  const rows = Array.from(catIds).map((cid) => {
    const cat = state.categoriesMap.get(cid) || { name: 'Lainnya', color: '#64748B' };
    const a = mapA.get(cid) || 0;
    const b = mapB.get(cid) || 0;
    return { name: cat.name, color: cat.color, a, b, total: a + b };
  });
  rows.sort((x, y) => y.total - x.total);

  if (rows.length === 0) {
    $('compare-cat-list').innerHTML = '<p class="section-subtitle">Belum ada pengeluaran untuk dibandingkan.</p>';
    return;
  }

  const maxCat = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b)));
  $('compare-cat-list').innerHTML = rows
    .slice(0, 8)
    .map((r) => {
      const diff = r.a - r.b;
      const pillCls = diff === 0 ? 'is-neutral' : diff < 0 ? 'is-good' : 'is-bad';
      const deltaLabel = r.b === 0 && r.a > 0 ? `▲ ${formatRupiah(r.a)} (baru)` : `${diff > 0 ? '▲' : '▼'} ${formatRupiah(Math.abs(diff))}`;
      return `<div class="compare-metric">
        <div class="compare-metric-head">
          <span class="legend-left"><span class="legend-swatch" style="background-color:${escapeHtml(r.color)};"></span><strong>${escapeHtml(r.name)}</strong></span>
          <span class="compare-delta-pill ${pillCls} tabular-nums">${deltaLabel}</span>
        </div>
        <div class="compare-bars">
          <div class="compare-bar-track"><div class="compare-bar-a" style="width:${Math.round((r.a / maxCat) * 100)}%;"></div></div>
          <div class="compare-bar-track"><div class="compare-bar-b" style="width:${Math.round((r.b / maxCat) * 100)}%;"></div></div>
        </div>
        <div class="section-subtitle tabular-nums">A: ${formatRupiah(r.a)} &middot; B: ${formatRupiah(r.b)}</div>
      </div>`;
    })
    .join('');
}

function renderAnnualHorizontalRecap(months, year) {
  const maxTotal = Math.max(1, ...months.map((m) => m.income + m.expense));
  $('annual-recap-bars').innerHTML = months
    .map((m) => {
      const incW = Math.round((m.income / maxTotal) * 100);
      const expW = Math.round((m.expense / maxTotal) * 100);
      const netCls = m.net >= 0 ? 'text-income' : 'text-expense';
      const netSign = m.net >= 0 ? '+' : '−';
      const netCompact = m.net === 0 ? 'Rp0' : `Rp${formatCompactRupiah(Math.abs(m.net))}`;
      return `<div class="annual-recap-row">
        <span class="annual-recap-month">${MONTH_SHORT_ID[m.monthIndex]} ${year}</span>
        <div class="annual-recap-bar">
          ${incW > 0 ? `<div class="annual-recap-inc" style="width:${incW}%;"></div>` : ''}
          ${expW > 0 ? `<div class="annual-recap-exp" style="width:${expW}%;"></div>` : ''}
        </div>
        <span class="annual-recap-net tabular-nums ${netCls}">${netSign}${netCompact}</span>
      </div>`;
    })
    .join('');
}

/* ==================== Settings View (7.jpeg - 10.jpeg) ==================== */

function switchSettingsTab(tab) {
  state.settingsTab = tab;
  try {
    sessionStorage.setItem('dompet_settings_tab', tab);
  } catch {
    // Ignore storage errors
  }
  document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.settingsTab === tab);
  });
  document.querySelectorAll('.settings-panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === `settings-panel-${tab}`);
  });
}

export async function renderSettingsView() {
  const [config, dirHandle, snapshots, allTx] = await Promise.all([
    getBackupConfig(),
    getSavedDirectoryHandle(),
    getRestoreSnapshots(),
    getAllTransactions()
  ]);

  state.walletBalances = computeWalletBalances(state.wallets, allTx);
  $('setting-backup-freq').value = config.frequency;

  const folderStatus = $('backup-folder-status');
  const clearFolderBtn = $('btn-clear-folder');
  if (!supportsFileSystemAccess()) {
    folderStatus.textContent = 'Browser tidak mendukung File System Access API. Ekspor menggunakan unduhan Blob & snapshot lokal.';
    $('btn-pick-folder').disabled = true;
    clearFolderBtn.hidden = true;
  } else if (dirHandle) {
    folderStatus.textContent = `Folder terpilih: ${dirHandle.name}`;
    clearFolderBtn.hidden = false;
  } else {
    folderStatus.textContent = 'Belum dipilih (menggunakan unduhan browser & snapshot IndexedDB).';
    clearFolderBtn.hidden = true;
  }

  const lastStatus = $('backup-last-status');
  if (snapshots && snapshots.length > 0) {
    const dt = new Date(snapshots[0].createdAt).toLocaleString('id-ID');
    lastStatus.textContent = `Snapshot cadangan terakhir: ${dt} (${snapshots[0].txCount} transaksi).`;
  } else {
    lastStatus.textContent = 'Snapshot cadangan terakhir: belum pernah dibuat.';
  }

  renderSnapshotList(snapshots);
  renderSettingsCategoryLists();
  renderSettingsWallets();
}

function renderSnapshotList(snapshots) {
  const container = $('snapshot-list');
  if (!snapshots || snapshots.length === 0) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = snapshots
    .map((snap) => {
      const dt = new Date(snap.createdAt).toLocaleString('id-ID');
      return `<div class="snapshot-item">
        <div>
          <strong>${escapeHtml(snap.reason)}</strong>
          <div class="setting-desc">${escapeHtml(dt)} &middot; ${snap.txCount} transaksi</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-restore-snapshot="${escapeHtml(snap.id)}">Pulihkan</button>
      </div>`;
    })
    .join('');
}

function renderSettingsCategoryLists() {
  const upSvg = getIconSvg('chevronUp', 13);
  const downSvg = getIconSvg('chevronDown', 13);

  const renderForType = (type, containerId) => {
    const container = $(containerId);
    if (!container) return;
    const list = state.categories.filter((c) => c.type === type);
    container.innerHTML = list
      .map(
        (cat, idx) => `
        <div class="manage-item-row">
          <div class="manage-item-left">
            <span class="tx-icon" style="background-color:${escapeHtml(cat.color)}; width:34px; height:34px;">
              ${getIconSvg(cat.icon, 16)}
            </span>
            <strong class="tx-title">${escapeHtml(cat.name)}</strong>
          </div>
          <div class="manage-item-right">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-cat="${escapeHtml(cat.id)}">Ubah</button>
            <div class="reorder-stack">
              <button type="button" class="reorder-btn" data-move-cat="${escapeHtml(cat.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Pindah ke atas">${upSvg}</button>
              <button type="button" class="reorder-btn" data-move-cat="${escapeHtml(cat.id)}" data-dir="1" ${idx === list.length - 1 ? 'disabled' : ''} aria-label="Pindah ke bawah">${downSvg}</button>
            </div>
          </div>
        </div>`
      )
      .join('');
  };

  renderForType('income', 'settings-income-list');
  renderForType('expense', 'settings-expense-list');
}

function renderSettingsWallets() {
  const container = $('settings-wallet-list');
  if (!container) return;
  const upSvg = getIconSvg('chevronUp', 13);
  const downSvg = getIconSvg('chevronDown', 13);
  const balMap = new Map(state.walletBalances.map((w) => [w.id, w.balance]));

  container.innerHTML = state.wallets
    .map((w, idx) => {
      const bal = balMap.has(w.id) ? balMap.get(w.id) : w.initialBalance || 0;
      return `
        <div class="manage-item-row">
          <div class="manage-item-left">
            <span class="tx-icon" style="background-color:${escapeHtml(w.color)}; width:36px; height:36px;">
              ${getIconSvg(w.icon, 17)}
            </span>
            <div class="tx-body">
              <div class="tx-title">${escapeHtml(w.name)}</div>
              <div class="tx-meta tabular-nums">${escapeHtml(w.kind)} · ${formatRupiah(bal)}</div>
            </div>
          </div>
          <div class="manage-item-right">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-wallet="${escapeHtml(w.id)}">Ubah</button>
            <div class="reorder-stack">
              <button type="button" class="reorder-btn" data-move-wallet="${escapeHtml(w.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Pindah ke atas">${upSvg}</button>
              <button type="button" class="reorder-btn" data-move-wallet="${escapeHtml(w.id)}" data-dir="1" ${idx === state.wallets.length - 1 ? 'disabled' : ''} aria-label="Pindah ke bawah">${downSvg}</button>
            </div>
          </div>
        </div>`;
    })
    .join('');
}

async function reorderCategories(catId, dir) {
  const target = state.categoriesMap.get(catId);
  if (!target) return;
  const list = state.categories.filter((c) => c.type === target.type);
  const idx = list.findIndex((c) => c.id === catId);
  const nextIdx = idx + dir;
  if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;

  [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
  await Promise.all(list.map((c, i) => saveCategory({ ...c, sortOrder: i })));
  await refreshCategories();
}

async function reorderWallets(walletId, dir) {
  const list = [...state.wallets];
  const idx = list.findIndex((w) => w.id === walletId);
  const nextIdx = idx + dir;
  if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;

  [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
  await Promise.all(list.map((w, i) => saveWallet({ ...w, sortOrder: i })));
  await refreshWallets();
  if (state.activeView === 'dashboard') renderDashboardView();
}

/* ==================== Modals ==================== */

function openModal(id) {
  $(id)?.classList.add('is-open');
}

function closeModal(id) {
  $(id)?.classList.remove('is-open');
}

function setTxModalType(type, selectedCatId = null) {
  state.txModalType = type;
  document.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.txType === type);
  });
  renderTxCategoryChips(type, selectedCatId);
}

function openOcrModal() {
  state.lastOcrResult = null;
  $('ocr-preview-wrap').hidden = true;
  $('ocr-preview-img').removeAttribute('src');
  $('ocr-progress-wrap').hidden = true;
  $('ocr-progress-bar').style.width = '0%';
  $('ocr-result-card').hidden = true;
  $('btn-ocr-apply').hidden = true;
  openModal('modal-ocr');
}

async function handleOcrFileSelected(file) {
  if (!file) return;
  const previewUrl = URL.createObjectURL(file);
  $('ocr-preview-img').src = previewUrl;
  $('ocr-preview-wrap').hidden = false;
  $('ocr-progress-wrap').hidden = false;
  $('ocr-result-card').hidden = true;
  $('btn-ocr-apply').hidden = true;

  try {
    const parsed = await scanReceiptFile(file, state.categories, (pct, text) => {
      $('ocr-progress-bar').style.width = `${pct}%`;
      $('ocr-progress-text').textContent = text;
    });

    state.lastOcrResult = parsed;
    const catName = state.categoriesMap.get(parsed.categoryId)?.name || 'Lainnya';
    $('ocr-res-amount').textContent = parsed.amount > 0 ? formatRupiah(parsed.amount) : 'Tidak terdeteksi (isi manual)';
    $('ocr-res-note').textContent = parsed.note || '-';
    $('ocr-res-date').textContent = formatDateID(parsed.date);
    $('ocr-res-cat').textContent = catName;
    $('ocr-res-raw').textContent = parsed.rawText || '(Teks kosong)';
    $('ocr-result-card').hidden = false;
    $('btn-ocr-apply').hidden = false;
    showToast(parsed.amount > 0 ? 'Struk berhasil dipindai.' : 'Teks terbaca, silakan cek jumlah total.', 'success');
  } catch (err) {
    $('ocr-progress-wrap').hidden = true;
    showToast(err.message || 'Gagal memindai struk.', 'error');
  } finally {
    setTimeout(() => URL.revokeObjectURL(previewUrl), 30000);
  }
}

export function openAddTransactionModal(prefill = null) {
  $('tx-modal-title').textContent = 'Tambah transaksi';
  $('tx-id').value = '';
  $('tx-amount').value = prefill && prefill.amount > 0 ? formatNumberInput(prefill.amount) : '';
  $('tx-date').value = prefill && prefill.date ? prefill.date : toLocalDateInput();
  $('tx-time').value = toLocalTimeInput();
  $('tx-note').value = prefill && prefill.note ? prefill.note : '';
  populateWalletSelects();
  setTxModalType('expense', prefill ? prefill.categoryId : null);
  openModal('modal-transaction');
  setTimeout(() => $('tx-amount').focus(), 40);
}

async function openEditTransactionModal(id) {
  const tx = await getTransaction(id);
  if (!tx || tx.type === 'transfer') return;
  $('tx-modal-title').textContent = 'Edit transaksi';
  $('tx-id').value = tx.id;
  $('tx-amount').value = formatNumberInput(tx.amount);
  $('tx-date').value = tx.date;
  $('tx-time').value = tx.time || '00:00';
  $('tx-note').value = tx.note || '';
  populateWalletSelects(tx.walletId || DEFAULT_WALLET_ID);
  setTxModalType(tx.type, tx.categoryId);
  openModal('modal-transaction');
}

function openTransferModal() {
  if (state.wallets.length < 2) {
    showToast('Minimal dibutuhkan 2 dompet untuk pindah saldo.', 'error');
    return;
  }
  populateWalletSelects();
  $('transfer-amount').value = '';
  $('transfer-date').value = toLocalDateInput();
  $('transfer-time').value = toLocalTimeInput();
  $('transfer-note').value = '';
  openModal('modal-transfer');
  setTimeout(() => $('transfer-amount').focus(), 40);
}

function openWalletModal(editWalletId = null) {
  const existing = editWalletId ? state.walletsMap.get(editWalletId) : null;
  const defaultIds = new Set(DEFAULT_WALLETS.map((w) => w.id));
  $('wallet-modal-title').textContent = existing ? 'Ubah dompet' : 'Tambah dompet baru';
  $('wallet-id').value = existing ? existing.id : '';
  $('wallet-name').value = existing ? existing.name : '';
  $('wallet-kind').value = existing ? existing.kind : 'Bank';
  $('wallet-initial').value = existing && existing.initialBalance ? formatNumberInput(existing.initialBalance) : '';
  state.newWalletIcon = existing ? existing.icon : 'banknote';
  state.newWalletColor = existing ? existing.color : '#158059';
  $('btn-delete-wallet-modal').hidden = !existing || defaultIds.has(existing.id);
  renderWalletPickers();
  openModal('modal-wallet');
}

function renderWalletPickers() {
  $('wallet-icon-picker').innerHTML = WALLET_ICON_KEYS.map(
    (key) => `
      <button type="button" class="icon-option${state.newWalletIcon === key ? ' is-selected' : ''}" data-pick-wicon="${key}" aria-label="Ikon ${key}">
        ${getIconSvg(key, 18)}
      </button>`
  ).join('');

  $('wallet-color-picker').innerHTML = CATEGORY_COLORS.map(
    (col) => `
      <button type="button" class="color-option${state.newWalletColor === col ? ' is-selected' : ''}" data-pick-wcolor="${col}" style="background-color: ${col};" aria-label="Warna ${col}"></button>`
  ).join('');
}

function openCategoryModal(defaultType = 'expense', editCatId = null) {
  const existing = editCatId ? state.categoriesMap.get(editCatId) : null;
  const defaultIds = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
  $('cat-modal-title').textContent = existing ? 'Ubah kategori' : 'Tambah kategori kustom';
  $('cat-id').value = existing ? existing.id : '';
  $('cat-name').value = existing ? existing.name : '';
  $('cat-type').value = existing ? existing.type : defaultType;
  state.newCatIcon = existing ? existing.icon : 'coffee';
  state.newCatColor = existing ? existing.color : CATEGORY_COLORS[0];
  $('btn-delete-cat-modal').hidden = !existing || defaultIds.has(existing.id);
  renderCategoryPickers();
  openModal('modal-category');
}

function renderCategoryPickers() {
  $('cat-icon-picker').innerHTML = CATEGORY_ICON_KEYS.map(
    (key) => `
      <button type="button" class="icon-option${state.newCatIcon === key ? ' is-selected' : ''}" data-pick-icon="${key}" aria-label="Ikon ${key}">
        ${getIconSvg(key, 18)}
      </button>`
  ).join('');

  $('cat-color-picker').innerHTML = CATEGORY_COLORS.map(
    (col) => `
      <button type="button" class="color-option${state.newCatColor === col ? ' is-selected' : ''}" data-pick-color="${col}" style="background-color: ${col};" aria-label="Warna ${col}"></button>`
  ).join('');
}

let confirmResolver = null;

function askConfirm({ title = 'Konfirmasi Hapus', message = 'Apakah Anda yakin ingin menghapus item ini?', confirmLabel = 'Hapus' }) {
  return new Promise((resolve) => {
    confirmResolver = resolve;
    $('confirm-modal-title').textContent = title;
    $('confirm-modal-message').textContent = message;
    $('btn-confirm-ok').textContent = confirmLabel;
    openModal('modal-confirm');
    setTimeout(() => $('btn-confirm-cancel').focus(), 30);
  });
}

function resolveConfirm(answer) {
  closeModal('modal-confirm');
  if (confirmResolver) {
    const fn = confirmResolver;
    confirmResolver = null;
    fn(answer);
  }
}

async function handleTransactionActionClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'edit') {
    await openEditTransactionModal(id);
  } else if (action === 'duplicate') {
    const orig = await getTransaction(id);
    if (!orig) return;
    await addTransaction({
      ...orig,
      id: generateId('tx'),
      date: toLocalDateInput(),
      time: toLocalTimeInput(),
      createdAt: Date.now()
    });
    showToast('Transaksi berhasil diduplikasi.', 'success');
    refreshActiveView();
  } else if (action === 'delete') {
    const tx = await getTransaction(id);
    if (!tx) return;
    const catName = tx.type === 'transfer' ? 'Transfer' : (state.categoriesMap.get(tx.categoryId)?.name || 'Transaksi');
    const label = tx.note ? `${tx.note} (${catName})` : catName;
    const ok = await askConfirm({
      title: tx.type === 'transfer' ? 'Hapus Transfer?' : 'Hapus Transaksi?',
      message: `Yakin ingin menghapus "${label}" sebesar ${formatRupiah(tx.amount)}? Tindakan ini tidak dapat dibatalkan.`
    });
    if (!ok) return;
    await deleteTransaction(id);
    showToast('Transaksi dihapus.');
    refreshActiveView();
  }
}

function refreshActiveView() {
  if (state.activeView === 'dashboard') renderDashboardView();
  else if (state.activeView === 'transactions') renderTransactionsView();
  else if (state.activeView === 'reports') renderReportsView();
  else if (state.activeView === 'settings') renderSettingsView();
}

/* ==================== Event Binding ==================== */

export function bindUIEvents() {
  hydrateStaticIcons();
  startLiveClock();
  bindSwipeNavigation();

  // Navigation
  document.querySelectorAll('.sidebar-nav-item, .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Sidebar & Mobile FAB Actions
  $('btn-fab-add').addEventListener('click', () => openAddTransactionModal());
  $('btn-sidebar-add').addEventListener('click', () => openAddTransactionModal());
  $('btn-sidebar-transfer').addEventListener('click', openTransferModal);
  $('btn-sidebar-scan').addEventListener('click', openOcrModal);
  $('btn-settings-transfer').addEventListener('click', openTransferModal);
  $('btn-sidebar-theme').addEventListener('click', () => {
    const isDark =
      state.theme === 'dark' ||
      (state.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(isDark ? 'light' : 'dark');
  });

  // Tap Wallet Card on Dashboard -> open Transaksi filtered by that wallet (Bulanan mode)
  $('dash-wallets-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-open-wallet]');
    if (!card) return;
    state.filters.walletId = card.dataset.openWallet;
    $('filter-wallet').value = state.filters.walletId;
    state.txPeriodMode = 'monthly';
    document.querySelectorAll('[data-tx-period]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.txPeriod === 'monthly');
    });
    switchView('transactions');
  });

  // Dashboard Quick Actions (Exact Order: Scan Struk, Pindah Saldo, Tambah Dompet, Ekspor Backup)
  $('qa-scan').addEventListener('click', openOcrModal);
  $('qa-transfer').addEventListener('click', openTransferModal);
  $('qa-wallet').addEventListener('click', () => openWalletModal());
  $('qa-backup').addEventListener('click', async () => {
    const res = await exportManualJSON();
    showToast(`Backup JSON tersimpan (${res.filename}).`, 'success');
  });
  $('btn-see-all-tx').addEventListener('click', () => switchView('transactions'));

  // OCR Modal Events
  $('btn-tx-scan-shortcut').addEventListener('click', () => {
    closeModal('modal-transaction');
    openOcrModal();
  });
  $('btn-ocr-camera').addEventListener('click', () => $('input-ocr-camera').click());
  $('btn-ocr-upload').addEventListener('click', () => $('input-ocr-upload').click());
  $('input-ocr-camera').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleOcrFileSelected(file);
  });
  $('input-ocr-upload').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleOcrFileSelected(file);
  });
  $('btn-ocr-apply').addEventListener('click', () => {
    const res = state.lastOcrResult;
    closeModal('modal-ocr');
    openAddTransactionModal(res);
  });

  // Transaction Action Delegation
  $('dash-recent-container').addEventListener('click', handleTransactionActionClick);
  $('tx-list-container').addEventListener('click', handleTransactionActionClick);

  // Transaksi Period Tabs & Interactive Picker
  document.querySelectorAll('[data-tx-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.txPeriodMode = btn.dataset.txPeriod;
      try {
        sessionStorage.setItem('dompet_tx_period', state.txPeriodMode);
      } catch {
        // Ignore storage errors
      }
      document.querySelectorAll('[data-tx-period]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.txPeriod === state.txPeriodMode);
      });
      renderTransactionsView();
    });
  });

  window.addEventListener('hashchange', () => {
    const hashView = window.location.hash.replace(/^#/, '');
    if (VIEWS_ORDER.includes(hashView) && hashView !== state.activeView) {
      switchView(hashView, { updateUrl: false });
    }
  });

  $('tx-picker-prev').addEventListener('click', () => {
    if (state.txPeriodMode === 'daily' || state.txPeriodMode === 'weekly') {
      if (state.txCalMonth === 0) {
        state.txCalMonth = 11;
        state.txCalYear -= 1;
      } else state.txCalMonth -= 1;
    } else if (state.txPeriodMode === 'monthly') {
      state.txCalYear -= 1;
    } else {
      state.txYearPageStart -= 9;
    }
    renderTransactionsView();
  });

  $('tx-picker-next').addEventListener('click', () => {
    if (state.txPeriodMode === 'daily' || state.txPeriodMode === 'weekly') {
      if (state.txCalMonth === 11) {
        state.txCalMonth = 0;
        state.txCalYear += 1;
      } else state.txCalMonth += 1;
    } else if (state.txPeriodMode === 'monthly') {
      state.txCalYear += 1;
    } else {
      state.txYearPageStart += 9;
    }
    renderTransactionsView();
  });

  $('tx-picker-body').addEventListener('click', (e) => {
    const dateBtn = e.target.closest('[data-pick-date]');
    if (dateBtn) {
      const iso = dateBtn.dataset.pickDate;
      if (state.txPeriodMode === 'weekly') {
        const pickedMon = toLocalDateInput(getMondayOfWeek(iso));
        if (!state.txWeekRangeEnd && pickedMon > state.txWeekRangeStart) {
          state.txWeekRangeEnd = pickedMon;
        } else {
          state.txWeekRangeStart = pickedMon;
          state.txWeekRangeEnd = null;
        }
      } else {
        if (!state.txRangeEnd && iso > state.txRangeStart) {
          state.txRangeEnd = iso;
        } else {
          state.txRangeStart = iso;
          state.txRangeEnd = null;
        }
      }
      renderTransactionsView();
      return;
    }

    const monthBtn = e.target.closest('[data-pick-month]');
    if (monthBtn) {
      const pickedMonth = monthBtn.dataset.pickMonth;
      if (!state.txMonthRangeEnd && pickedMonth > state.txMonthRangeStart) {
        state.txMonthRangeEnd = pickedMonth;
      } else {
        state.txMonthRangeStart = pickedMonth;
        state.txMonthRangeEnd = null;
      }
      renderTransactionsView();
      return;
    }

    const yearBtn = e.target.closest('[data-pick-year]');
    if (yearBtn) {
      const pickedYear = Number(yearBtn.dataset.pickYear);
      if (!state.txYearRangeEnd && pickedYear > state.txYearRangeStart) {
        state.txYearRangeEnd = pickedYear;
      } else {
        state.txYearRangeStart = pickedYear;
        state.txYearRangeEnd = null;
      }
      renderTransactionsView();
    }
  });

  // Transaksi Filters
  let searchTimer = null;
  $('filter-search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.search = e.target.value;
      renderTransactionsView();
    }, 150);
  });

  $('filter-type').addEventListener('change', (e) => {
    state.filters.type = e.target.value;
    renderTransactionsView();
  });

  $('filter-wallet').addEventListener('change', (e) => {
    state.filters.walletId = e.target.value;
    renderTransactionsView();
  });

  $('filter-category').addEventListener('change', (e) => {
    state.filters.categoryId = e.target.value;
    renderTransactionsView();
  });

  $('btn-reset-filter').addEventListener('click', () => {
    state.filters = { search: '', type: 'all', walletId: 'all', categoryId: 'all' };
    $('filter-search').value = '';
    $('filter-type').value = 'all';
    $('filter-wallet').value = 'all';
    $('filter-category').value = 'all';
    renderTransactionsView();
  });

  $('btn-load-more').addEventListener('click', () => {
    state.renderedCount += PAGE_SIZE;
    renderTransactionsSlice();
  });

  // Transaction Modal
  document.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.addEventListener('click', () => setTxModalType(btn.dataset.txType));
  });

  $('tx-category-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-select-cat]');
    if (!chip) return;
    renderTxCategoryChips(state.txModalType, chip.dataset.selectCat);
  });

  $('tx-amount').addEventListener('input', (e) => {
    e.target.value = formatNumberInput(e.target.value);
  });

  $('form-transaction').addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = parseRupiahInput($('tx-amount').value);
    if (amount <= 0) {
      showToast('Masukkan jumlah uang lebih dari Rp 0.', 'error');
      return;
    }

    const existingId = $('tx-id').value;
    const payload = {
      id: existingId || generateId('tx'),
      type: state.txModalType,
      amount,
      walletId: $('tx-wallet').value || DEFAULT_WALLET_ID,
      categoryId: $('tx-category').value || state.txModalCategoryId,
      date: $('tx-date').value,
      time: $('tx-time').value || '00:00',
      note: $('tx-note').value
    };

    if (existingId) {
      await updateTransaction(payload);
      showToast('Transaksi diperbarui.', 'success');
    } else {
      await addTransaction(payload);
      showToast('Transaksi berhasil dicatat.', 'success');
    }

    closeModal('modal-transaction');
    refreshActiveView();
  });

  // Transfer Modal
  $('transfer-amount').addEventListener('input', (e) => {
    e.target.value = formatNumberInput(e.target.value);
  });

  $('form-transfer').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fromId = $('transfer-from').value;
    const toId = $('transfer-to').value;
    if (fromId === toId) {
      showToast('Dompet asal dan tujuan harus berbeda.', 'error');
      return;
    }
    const amount = parseRupiahInput($('transfer-amount').value);
    if (amount <= 0) {
      showToast('Masukkan jumlah transfer lebih dari Rp 0.', 'error');
      return;
    }

    await addTransaction({
      id: generateId('trf'),
      type: 'transfer',
      amount,
      walletId: fromId,
      toWalletId: toId,
      categoryId: 'transfer',
      date: $('transfer-date').value,
      time: $('transfer-time').value || '00:00',
      note: $('transfer-note').value
    });

    closeModal('modal-transfer');
    showToast('Pindah saldo berhasil dicatat.', 'success');
    refreshActiveView();
  });

  // Wallet Modal (Add / Edit / Delete)
  $('wallet-initial').addEventListener('input', (e) => {
    e.target.value = formatNumberInput(e.target.value);
  });

  $('btn-open-wallet-modal').addEventListener('click', () => openWalletModal());

  $('wallet-icon-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-wicon]');
    if (!btn) return;
    state.newWalletIcon = btn.dataset.pickWicon;
    renderWalletPickers();
  });

  $('wallet-color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-wcolor]');
    if (!btn) return;
    state.newWalletColor = btn.dataset.pickWcolor;
    renderWalletPickers();
  });

  $('form-wallet').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('wallet-name').value.trim();
    if (!name) return;
    const editId = $('wallet-id').value;
    const existing = editId ? state.walletsMap.get(editId) : null;
    await saveWallet({
      id: editId || generateId('wallet'),
      name,
      kind: $('wallet-kind').value,
      initialBalance: parseRupiahInput($('wallet-initial').value),
      icon: state.newWalletIcon,
      color: state.newWalletColor,
      sortOrder: existing ? existing.sortOrder : state.wallets.length
    });
    await refreshWallets();
    closeModal('modal-wallet');
    showToast(existing ? `Dompet "${name}" diperbarui.` : `Dompet "${name}" ditambahkan.`, 'success');
    refreshActiveView();
  });

  $('btn-delete-wallet-modal').addEventListener('click', async () => {
    const id = $('wallet-id').value;
    if (!id) return;
    const wName = state.walletsMap.get(id)?.name || 'dompet ini';
    const ok = await askConfirm({
      title: 'Hapus Dompet?',
      message: `Yakin ingin menghapus dompet "${wName}"? Tindakan ini tidak dapat dibatalkan.`
    });
    if (!ok) return;
    await deleteWallet(id);
    await refreshWallets();
    closeModal('modal-wallet');
    showToast('Dompet dihapus.');
    refreshActiveView();
  });

  // Reports Selectors & Comparison
  $('rep-month-select').addEventListener('change', (e) => {
    state.repMonthKey = e.target.value;
    renderReportsView();
  });

  $('rep-year-select').addEventListener('change', (e) => {
    state.repYear = Number(e.target.value);
    renderReportsView();
  });

  $('compare-month-a').addEventListener('change', (e) => {
    state.compareMonthA = e.target.value;
    renderReportsView();
  });

  $('compare-month-b').addEventListener('change', (e) => {
    state.compareMonthB = e.target.value;
    renderReportsView();
  });

  $('btn-compare-swap').addEventListener('click', () => {
    [state.compareMonthA, state.compareMonthB] = [state.compareMonthB, state.compareMonthA];
    renderReportsView();
  });

  $('btn-compare-reset').addEventListener('click', () => {
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    state.compareMonthA = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    state.compareMonthB = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    renderReportsView();
  });

  $('btn-export-report-csv').addEventListener('click', async () => {
    const yearTx = await getTransactionsByYear(state.repYear);
    if (yearTx.length === 0) {
      showToast('Tidak ada transaksi pada tahun ini.', 'error');
      return;
    }
    const fn = exportTransactionsCSV(yearTx, state.categoriesMap, String(state.repYear), state.walletsMap);
    showToast(`CSV diunduh: ${fn}`, 'success');
  });

  // Settings Sub-Tabs, Theme & Font
  document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
  });

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
  });

  $('setting-font-select').addEventListener('change', (e) => {
    applyFont(e.target.value);
    showToast('Font aplikasi diperbarui.', 'success');
  });

  // Settings Laporan Actions
  $('btn-dl-month-csv').addEventListener('click', async () => {
    const monthTx = await getTransactionsByMonth(state.repMonthKey);
    if (monthTx.length === 0) {
      showToast('Belum ada transaksi pada bulan laporan ini.', 'error');
      return;
    }
    const fn = exportTransactionsCSV(monthTx, state.categoriesMap, state.repMonthKey, state.walletsMap);
    showToast(`CSV diunduh: ${fn}`, 'success');
  });

  $('btn-dl-year-csv').addEventListener('click', async () => {
    const yearTx = await getTransactionsByYear(state.repYear);
    if (yearTx.length === 0) {
      showToast('Belum ada transaksi pada tahun ini.', 'error');
      return;
    }
    const fn = exportTransactionsCSV(yearTx, state.categoriesMap, String(state.repYear), state.walletsMap);
    showToast(`CSV diunduh: ${fn}`, 'success');
  });

  $('btn-print-pdf').addEventListener('click', () => {
    switchView('reports');
    setTimeout(() => window.print(), 200);
  });

  // Settings Backup & Restore
  $('setting-backup-freq').addEventListener('change', async (e) => {
    await saveBackupConfig({ frequency: e.target.value });
    showToast('Jadwal backup otomatis disimpan.', 'success');
  });

  $('btn-pick-folder').addEventListener('click', async () => {
    try {
      const handle = await pickBackupDirectory();
      showToast(`Folder backup dipilih: ${handle.name}`, 'success');
      renderSettingsView();
    } catch (err) {
      if (err.name !== 'AbortError') showToast(err.message || 'Gagal memilih folder.', 'error');
    }
  });

  $('btn-clear-folder').addEventListener('click', async () => {
    const ok = await askConfirm({
      title: 'Hapus Direktori Backup?',
      message: 'Yakin ingin melepas folder backup lokal yang dipilih? Backup otomatis akan kembali menggunakan snapshot browser.',
      confirmLabel: 'Ya, Hapus'
    });
    if (!ok) return;
    await clearBackupDirectory();
    showToast('Folder backup dilepaskan.');
    renderSettingsView();
  });

  $('btn-create-snapshot').addEventListener('click', async () => {
    await createAutoRestoreSnapshot('Manual Snapshot');
    showToast('Snapshot cadangan berhasil dibuat.', 'success');
    renderSettingsView();
  });

  $('snapshot-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-restore-snapshot]');
    if (!btn) return;
    try {
      await restoreFromSnapshot(btn.dataset.restoreSnapshot);
      await Promise.all([refreshCategories(), refreshWallets()]);
      showToast('Data berhasil dipulihkan dari snapshot.', 'success');
      renderDashboardView();
    } catch (err) {
      showToast(err.message || 'Gagal memulihkan snapshot.', 'error');
    }
  });

  $('btn-export-json').addEventListener('click', async () => {
    const res = await exportManualJSON();
    showToast(`Backup JSON tersimpan (${res.filename}).`, 'success');
    renderSettingsView();
  });

  $('btn-import-json').addEventListener('click', () => $('input-import-file').click());

  $('input-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importBackupFile(file);
      await Promise.all([refreshCategories(), refreshWallets()]);
      showToast(`Berhasil mengimpor ${res.transactions.length} transaksi.`, 'success');
      renderSettingsView();
    } catch (err) {
      showToast(err.message || 'Gagal mengimpor berkas JSON.', 'error');
    }
  });

  $('btn-export-all-csv').addEventListener('click', async () => {
    const all = await getAllTransactions();
    if (all.length === 0) {
      showToast('Belum ada transaksi untuk diekspor.', 'error');
      return;
    }
    const fn = exportTransactionsCSV(all, state.categoriesMap, 'semua', state.walletsMap);
    showToast(`CSV diunduh: ${fn}`, 'success');
  });

  // Settings Categories (Edit + Reorder + Add)
  $('btn-add-income-cat').addEventListener('click', () => openCategoryModal('income'));
  $('btn-add-expense-cat').addEventListener('click', () => openCategoryModal('expense'));

  const handleCatListClick = async (e) => {
    const editBtn = e.target.closest('[data-edit-cat]');
    if (editBtn) {
      openCategoryModal('expense', editBtn.dataset.editCat);
      return;
    }
    const moveBtn = e.target.closest('[data-move-cat]');
    if (moveBtn) {
      await reorderCategories(moveBtn.dataset.moveCat, Number(moveBtn.dataset.dir));
    }
  };
  $('settings-income-list').addEventListener('click', handleCatListClick);
  $('settings-expense-list').addEventListener('click', handleCatListClick);

  // Settings Wallets (Edit + Reorder)
  $('settings-wallet-list').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-wallet]');
    if (editBtn) {
      openWalletModal(editBtn.dataset.editWallet);
      return;
    }
    const moveBtn = e.target.closest('[data-move-wallet]');
    if (moveBtn) {
      await reorderWallets(moveBtn.dataset.moveWallet, Number(moveBtn.dataset.dir));
    }
  });

  // Category Modal
  $('cat-icon-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-icon]');
    if (!btn) return;
    state.newCatIcon = btn.dataset.pickIcon;
    renderCategoryPickers();
  });

  $('cat-color-picker').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-color]');
    if (!btn) return;
    state.newCatColor = btn.dataset.pickColor;
    renderCategoryPickers();
  });

  $('form-category').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('cat-name').value.trim();
    if (!name) return;
    const editId = $('cat-id').value;
    const existing = editId ? state.categoriesMap.get(editId) : null;
    await saveCategory({
      id: editId || generateId('cat'),
      name,
      type: $('cat-type').value,
      icon: state.newCatIcon,
      color: state.newCatColor,
      sortOrder: existing && typeof existing.sortOrder === 'number' ? existing.sortOrder : state.categories.length
    });
    await refreshCategories();
    closeModal('modal-category');
    showToast(existing ? `Kategori "${name}" diperbarui.` : `Kategori "${name}" ditambahkan.`, 'success');
  });

  $('btn-delete-cat-modal').addEventListener('click', async () => {
    const id = $('cat-id').value;
    if (!id) return;
    const cName = state.categoriesMap.get(id)?.name || 'kategori ini';
    const ok = await askConfirm({
      title: 'Hapus Kategori?',
      message: `Yakin ingin menghapus kategori "${cName}"? Tindakan ini tidak dapat dibatalkan.`
    });
    if (!ok) return;
    await deleteCategory(id);
    await refreshCategories();
    closeModal('modal-category');
    showToast('Kategori dihapus.');
  });

  // Reusable Confirm Modal Handlers
  $('btn-confirm-ok').addEventListener('click', () => resolveConfirm(true));
  $('btn-confirm-cancel').addEventListener('click', () => resolveConfirm(false));
  $('btn-confirm-close').addEventListener('click', () => resolveConfirm(false));
  $('modal-confirm').addEventListener('click', (e) => {
    if (e.target === $('modal-confirm')) resolveConfirm(false);
  });

  // Danger Zone: Double Confirmation Reset
  $('btn-open-reset-modal').addEventListener('click', () => {
    $('reset-confirm-input').value = '';
    $('btn-confirm-reset').disabled = true;
    openModal('modal-reset');
  });

  $('reset-confirm-input').addEventListener('input', (e) => {
    $('btn-confirm-reset').disabled = e.target.value.trim() !== RESET_CONFIRM_KEYWORD;
  });

  $('btn-confirm-reset').addEventListener('click', async () => {
    await clearAllData();
    await Promise.all([refreshCategories(), refreshWallets()]);
    closeModal('modal-reset');
    showToast('Seluruh data berhasil direset.', 'success');
    switchView('dashboard');
  });

  // Modal Close Handlers
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('is-open');
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('modal-confirm')?.classList.contains('is-open')) {
        resolveConfirm(false);
        return;
      }
      document.querySelectorAll('.modal-backdrop.is-open').forEach((m) => m.classList.remove('is-open'));
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (state.activeView !== 'reports') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderReportsView(), 120);
  });

  const updateNetworkStatus = () => {
    const pill = $('network-status');
    const text = $('network-status-text');
    if (!pill || !text) return;
    const online = navigator.onLine;
    pill.classList.toggle('is-offline', !online);
    text.textContent = online ? 'Online' : 'Offline';
  };
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();
}
