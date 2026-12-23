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
  formatShortRupiah,
  generateId,
  getIconSvg,
  parseRupiahInput,
  toLocalDateInput,
  toLocalTimeInput
} from '../utils/constants.js';
import {
  addDebt,
  addTransaction,
  clearAllData,
  deleteCategory,
  deleteDebt,
  deleteTransaction,
  deleteWallet,
  getAllCategories,
  getAllDebts,
  getAllTransactions,
  getAllWallets,
  getDebt,
  getSetting,
  getTransaction,
  getTransactionsByMonth,
  getTransactionsByYear,
  saveCategory,
  saveDebt,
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
const ALL_VIEWS = [...VIEWS_ORDER, 'debts'];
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
  lastOcrResult: null,

  // Hutang & Piutang
  debtDirection: 'receivable',
  debtFormDirection: 'receivable',
  debtPaymentMode: 'single',
  debtPayModalMode: 'installment',
  debtsCache: [],
  activeDebtDetailId: null,
  paymentDebtId: null,
  paymentDebtSnapshot: null
};

const $ = (id) => document.getElementById(id);

/* ==================== Boot State ==================== */

export function finishBoot() {
  document.body.classList.remove('is-booting', 'is-boot-error');
  const loading = $('app-loading');
  if (loading) loading.hidden = true;
  const errorPanel = $('app-error');
  if (errorPanel) errorPanel.hidden = true;
  $('app-main')?.removeAttribute('aria-busy');
}

export function showBootError() {
  document.body.classList.remove('is-booting');
  document.body.classList.add('is-boot-error');
  const loading = $('app-loading');
  if (loading) loading.hidden = true;
  const errorPanel = $('app-error');
  if (errorPanel) errorPanel.hidden = false;
  $('app-main')?.removeAttribute('aria-busy');
  $('btn-retry-boot')?.focus();
}

/* ==================== Radio Group ARIA Sync ==================== */

function syncRadioGroupAria(target) {
  let groups;
  if (!target) {
    groups = Array.from(document.querySelectorAll('[role="radiogroup"]'));
  } else if (target instanceof Element) {
    const group = target.matches('[role="radiogroup"]') ? target : target.closest('[role="radiogroup"]');
    groups = group ? [group] : Array.from(target.querySelectorAll('[role="radiogroup"]'));
  } else {
    const found = new Set();
    document.querySelectorAll(target).forEach((el) => {
      const group = el.matches('[role="radiogroup"]') ? el : el.closest('[role="radiogroup"]');
      if (group) found.add(group);
    });
    groups = Array.from(found);
  }
  groups.forEach((group) => {
    const radios = Array.from(group.querySelectorAll('[role="radio"]'));
    if (!radios.length) return;
    const isActive = (r) => r.classList.contains('is-active') || r.classList.contains('is-selected');
    const hasActive = radios.some(isActive);
    radios.forEach((r, i) => {
      const active = isActive(r);
      r.setAttribute('aria-checked', active ? 'true' : 'false');
      r.setAttribute('tabindex', active || (!hasActive && i === 0) ? '0' : '-1');
    });
  });
}

/* ==================== URL / Hash State ==================== */

function parseHash(rawHash = window.location.hash) {
  const raw = rawHash.replace(/^#/, '');
  const [viewPart, queryPart = ''] = raw.split('?');
  return { view: viewPart, params: new URLSearchParams(queryPart) };
}

function buildHash(viewName, params = {}) {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined || v === '' || v === 'all') return;
    usp.set(k, String(v));
  });
  const qs = usp.toString();
  return `#${viewName}${qs ? `?${qs}` : ''}`;
}

function getViewUrlParams(viewName = state.activeView) {
  if (viewName === 'transactions') {
    return {
      period: state.txPeriodMode,
      q: state.filters.search.trim(),
      type: state.filters.type,
      wallet: state.filters.walletId,
      category: state.filters.categoryId
    };
  }
  if (viewName === 'reports') {
    return {
      m: state.repMonthKey,
      y: state.repYear,
      a: state.compareMonthA,
      b: state.compareMonthB
    };
  }
  if (viewName === 'settings') return { tab: state.settingsTab };
  return {};
}

function syncUrlState({ replace = true } = {}) {
  if (!state.activeView) return;
  const next = buildHash(state.activeView, getViewUrlParams(state.activeView));
  if (window.location.hash === next) return;
  if (replace) window.history.replaceState(null, '', next);
  else window.history.pushState(null, '', next);
}

function applyUrlParams(viewName, params) {
  const periodParam = params.get('period');
  if (periodParam && ['daily', 'weekly', 'monthly', 'annual'].includes(periodParam)) {
    state.txPeriodMode = periodParam;
    try {
      sessionStorage.setItem('dompet_tx_period', periodParam);
    } catch {
      // Ignore storage errors
    }
    document.querySelectorAll('[data-tx-period]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.txPeriod === periodParam);
    });
    syncRadioGroupAria('[data-tx-period]');
  }

  if (viewName === 'transactions') {
    const typeParam = params.get('type');
    const walletParam = params.get('wallet');
    const categoryParam = params.get('category');
    const nextFilters = {
      search: params.get('q') || '',
      type: ['all', 'income', 'expense', 'transfer'].includes(typeParam) ? typeParam : 'all',
      walletId: walletParam || 'all',
      categoryId: categoryParam || 'all'
    };
    if (nextFilters.walletId !== 'all' && state.wallets.length && !state.walletsMap.has(nextFilters.walletId)) {
      nextFilters.walletId = 'all';
    }
    if (nextFilters.categoryId !== 'all' && state.categories.length && !state.categoriesMap.has(nextFilters.categoryId)) {
      nextFilters.categoryId = 'all';
    }
    state.filters = nextFilters;
    if ($('filter-search')) $('filter-search').value = nextFilters.search;
    if ($('filter-type')) $('filter-type').value = nextFilters.type;
    if ($('filter-wallet')) $('filter-wallet').value = nextFilters.walletId;
    if ($('filter-category')) $('filter-category').value = nextFilters.categoryId;
  }

  if (viewName === 'settings') {
    const tab = params.get('tab');
    if (['general', 'income', 'expense', 'wallets'].includes(tab)) {
      switchSettingsTab(tab, { syncUrl: false });
    }
  }

  if (viewName === 'reports') {
    const m = params.get('m');
    const y = params.get('y');
    const a = params.get('a');
    const b = params.get('b');
    if (/^\d{4}-\d{2}$/.test(m || '')) state.repMonthKey = m;
    if (/^\d{4}$/.test(y || '')) state.repYear = Number(y);
    if (/^\d{4}-\d{2}$/.test(a || '')) state.compareMonthA = a;
    if (/^\d{4}-\d{2}$/.test(b || '')) state.compareMonthB = b;
  }
}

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
  syncRadioGroupAria('[data-theme-choice]');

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
  const footerYear = $('footer-year');
  if (footerYear) footerYear.textContent = String(new Date().getFullYear());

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
  const setDebtIcon = (id, iconName, size) => {
    const el = $(id);
    if (el) el.innerHTML = getIconSvg(iconName, size);
  };
  setDebtIcon('btn-debts-back', 'chevronLeft', 18);
  setDebtIcon('icon-debt-add', 'plus', 15);
  setDebtIcon('icon-debts-dash', 'swap', 18);
  setDebtIcon('icon-debts-arrow', 'chevronRight', 16);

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
      return `<option value="${escapeHtml(w.id)}">${escapeHtml(w.name)} (${formatRupiah(bal)})</option>`;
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

  const debtWallet = $('debt-wallet');
  if (debtWallet) {
    const prevDebtWallet = selectedWalletId !== null && selectedWalletId !== undefined
      ? selectedWalletId
      : debtWallet.value;
    debtWallet.innerHTML = '<option value="">Tidak terkait dompet</option>' + optionsHtml;
    if (prevDebtWallet && state.walletsMap.has(prevDebtWallet)) debtWallet.value = prevDebtWallet;
    else debtWallet.value = '';
  }

  const debtPayWallet = $('debt-pay-wallet');
  if (debtPayWallet) {
    debtPayWallet.innerHTML = optionsHtml;
    if (selectedWalletId && state.walletsMap.has(selectedWalletId)) debtPayWallet.value = selectedWalletId;
    else if (state.wallets.length > 0) debtPayWallet.value = state.wallets[0].id;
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
  syncRadioGroupAria(container);
}

/* ==================== View Switching & Touch Swipe ==================== */

export function switchView(viewName, { updateUrl = true, replace = false } = {}) {
  if (!ALL_VIEWS.includes(viewName)) return;
  state.activeView = viewName;

  try {
    sessionStorage.setItem('dompet_active_view', viewName);
  } catch {
    // Ignore storage quota errors
  }

  if (updateUrl) {
    const nextHash = buildHash(viewName, getViewUrlParams(viewName));
    if (window.location.hash !== nextHash) {
      if (replace) window.history.replaceState(null, '', nextHash);
      else window.history.pushState(null, '', nextHash);
    }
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
  if (viewName === 'debts') return renderDebtsView();
}

export function getSavedInitialView() {
  const { view: hashView } = parseHash();
  if (ALL_VIEWS.includes(hashView)) return hashView;

  const navEntry = performance.getEntriesByType?.('navigation')?.[0];
  const isReload = !navEntry || navEntry.type === 'reload';

  if (!isReload) return 'dashboard';

  try {
    const saved = sessionStorage.getItem('dompet_active_view');
    if (ALL_VIEWS.includes(saved)) return saved;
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
  const { params } = parseHash();

  try {
    if (!params.has('period')) {
      const savedPeriod = sessionStorage.getItem('dompet_tx_period');
      if (['daily', 'weekly', 'monthly', 'annual'].includes(savedPeriod)) {
        state.txPeriodMode = savedPeriod;
        document.querySelectorAll('[data-tx-period]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.txPeriod === savedPeriod);
        });
        syncRadioGroupAria('[data-tx-period]');
      }
    }
    if (!params.has('tab')) {
      const savedSetTab = sessionStorage.getItem('dompet_settings_tab');
      if (['general', 'income', 'expense', 'wallets'].includes(savedSetTab)) {
        switchSettingsTab(savedSetTab, { syncUrl: false });
      }
    }
  } catch {
    // Ignore storage access errors
  }

  applyUrlParams(targetView, params);
  await switchView(targetView, { replace: true });
}

function handleLocationChange() {
  const { view, params } = parseHash();
  const targetView = ALL_VIEWS.includes(view) ? view : state.activeView;
  applyUrlParams(targetView, params);
  if (targetView !== state.activeView) {
    switchView(targetView, { updateUrl: false });
  } else {
    refreshActiveView();
  }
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
    if (idx < 0) return;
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
  const [allTx, allDebts] = await Promise.all([getAllTransactions(), getAllDebts()]);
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
  renderDashboardDebtsCard(allDebts);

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

/* ==================== Hutang & Piutang ==================== */

function daysBetweenIso(startIso, endIso) {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000);
}

function addMonthsIso(isoDate, deltaMonths) {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const totalMonths = (y * 12 + (m - 1)) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const targetDay = Math.min(d, maxDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

function addInstallmentIntervalIso(startIso, interval, stepIndex) {
  if (interval === 'weekly') return addDaysIso(startIso, stepIndex * 7);
  if (interval === 'biweekly') return addDaysIso(startIso, stepIndex * 14);
  return addMonthsIso(startIso, stepIndex);
}

function getInstallmentIntervalLabel(interval) {
  if (interval === 'weekly') return 'Mingguan';
  if (interval === 'biweekly') return '2 Mingguan';
  return 'Bulanan';
}

function getInstallmentIntervalShort(interval) {
  if (interval === 'weekly') return 'mgg';
  if (interval === 'biweekly') return '2 mgg';
  return 'bln';
}

function formatShortDateID(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_SHORT_ID[m - 1]} ${y}`;
}

function computeInstallmentSchedule(debt, precomputedPaid = null) {
  if (!debt || debt.paymentMode !== 'installment') return null;
  const count = Math.round(Number(debt.installmentCount) || 0);
  const total = Math.max(0, Math.round(Number(debt.amount) || 0));
  if (count < 2 || total <= 0) return null;

  const interval = ['weekly', 'biweekly', 'monthly'].includes(debt.installmentInterval)
    ? debt.installmentInterval
    : 'monthly';
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(debt.installmentStartDate || ''))
    ? String(debt.installmentStartDate)
    : (debt.dueDate || debt.date || toLocalDateInput());

  const paid = precomputedPaid !== null
    ? precomputedPaid
    : (Array.isArray(debt.payments) ? debt.payments : []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const baseAmount = Math.floor(total / count);
  const items = [];
  let cumulative = 0;
  let paidSlotsCount = 0;
  let nextSlot = null;

  for (let i = 0; i < count; i++) {
    const slotAmount = i === count - 1 ? total - baseAmount * (count - 1) : baseAmount;
    const prevCumulative = cumulative;
    cumulative += slotAmount;
    const dueDate = addInstallmentIntervalIso(startDate, interval, i);

    let status = 'unpaid';
    let paidInSlot = 0;
    if (paid >= cumulative) {
      status = 'paid';
      paidInSlot = slotAmount;
      paidSlotsCount += 1;
    } else if (paid > prevCumulative) {
      status = 'partial';
      paidInSlot = paid - prevCumulative;
    }

    const slot = {
      index: i + 1,
      amount: slotAmount,
      dueDate,
      status,
      paidInSlot,
      remainingInSlot: Math.max(0, slotAmount - paidInSlot)
    };
    if (!nextSlot && status !== 'paid') nextSlot = slot;
    items.push(slot);
  }

  return {
    count,
    interval,
    intervalLabel: getInstallmentIntervalLabel(interval),
    intervalShort: getInstallmentIntervalShort(interval),
    startDate,
    endDate: items[items.length - 1]?.dueDate || startDate,
    baseAmount,
    lastAmount: items[items.length - 1]?.amount || baseAmount,
    paidSlotsCount,
    nextSlot,
    items
  };
}

function computeDebtMetrics(debt) {
  const payments = Array.isArray(debt.payments) ? debt.payments : [];
  const paid = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const amount = Math.max(0, Number(debt.amount) || 0);
  const remaining = Math.max(0, amount - paid);
  const paidPct = amount > 0 ? Math.min(100, Math.round((paid / amount) * 100)) : 0;
  const schedule = computeInstallmentSchedule(debt, paid);
  const effectiveDueDate = schedule
    ? (schedule.nextSlot ? schedule.nextSlot.dueDate : schedule.endDate)
    : (debt.dueDate || null);
  return {
    paid,
    amount,
    remaining,
    paidPct,
    isPaid: remaining <= 0,
    paymentCount: payments.length,
    schedule,
    effectiveDueDate
  };
}

function getDebtPaidDate(debt) {
  const payments = [...(debt.payments || [])].sort(
    (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0)
  );
  return payments[0]?.date || null;
}

function getDebtStatus(debt, todayIso = toLocalDateInput(), precomputed = null) {
  const metrics = precomputed || computeDebtMetrics(debt);
  if (metrics.isPaid) {
    return { code: 'paid', label: 'Lunas', cls: 'is-paid', priority: 3, sortDays: 0, ...metrics };
  }
  const dueDate = metrics.effectiveDueDate;
  if (dueDate) {
    if (dueDate < todayIso) {
      const lateDays = Math.max(1, daysBetweenIso(dueDate, todayIso));
      return { code: 'overdue', label: `Telat ${lateDays} hari`, cls: 'is-overdue', priority: 0, sortDays: -lateDays, ...metrics };
    }
    const daysLeft = daysBetweenIso(todayIso, dueDate);
    if (daysLeft <= 7) {
      const label = daysLeft === 0 ? 'Jatuh tempo hari ini' : `Jatuh tempo ${daysLeft} hari lagi`;
      return { code: 'due', label, cls: 'is-due', priority: 1, sortDays: daysLeft, ...metrics };
    }
    return { code: 'unpaid', label: 'Belum lunas', cls: 'is-unpaid', priority: 2, sortDays: daysLeft, ...metrics };
  }
  return { code: 'unpaid', label: 'Belum lunas', cls: 'is-unpaid', priority: 2, sortDays: 999999, ...metrics };
}

function getPersonInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function renderDashboardDebtsCard(debts) {
  const card = $('dash-debts-card');
  if (!card) return;
  const today = toLocalDateInput();
  let receivableTotal = 0;
  let payableTotal = 0;
  let dueCount = 0;

  for (const debt of debts) {
    const metrics = computeDebtMetrics(debt);
    if (debt.direction === 'payable') payableTotal += metrics.remaining;
    else receivableTotal += metrics.remaining;
    const status = getDebtStatus(debt, today, metrics);
    if (status.code === 'overdue' || status.code === 'due') dueCount += 1;
  }

  $('dash-debt-receivable').textContent = formatRupiah(receivableTotal);
  $('dash-debt-payable').textContent = formatRupiah(payableTotal);
  const badge = $('dash-debts-due-badge');
  if (badge) {
    badge.hidden = dueCount === 0;
    badge.textContent = `${dueCount} jatuh tempo`;
  }
}

function syncDebtDirectionButtons() {
  document.querySelectorAll('[data-debt-direction]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.debtDirection === state.debtDirection);
  });
  syncRadioGroupAria('[data-debt-direction]');
}

function setDebtFormDirection(direction) {
  state.debtFormDirection = direction === 'payable' ? 'payable' : 'receivable';
  document.querySelectorAll('[data-debt-form-direction]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.debtFormDirection === state.debtFormDirection);
  });
  syncRadioGroupAria('[data-debt-form-direction]');
}

function setDebtPaymentMode(mode) {
  const next = mode === 'installment' ? 'installment' : 'single';
  state.debtPaymentMode = next;
  document.querySelectorAll('[data-debt-payment-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.debtPaymentMode === next);
  });
  syncRadioGroupAria('[data-debt-payment-mode]');
  const singleWrap = $('debt-single-due-wrap');
  const instWrap = $('debt-installment-wrap');
  if (singleWrap) singleWrap.hidden = next === 'installment';
  if (instWrap) instWrap.hidden = next !== 'installment';
  if (next === 'installment') {
    const startInput = $('debt-installment-start');
    if (startInput && !startInput.value) {
      const interval = $('debt-installment-interval')?.value || 'monthly';
      const fallback = $('debt-due-date')?.value || addInstallmentIntervalIso(toLocalDateInput(), interval, 1);
      startInput.value = fallback;
    }
    updateDebtInstallmentPreview();
  }
}

function syncInstallmentCountChips() {
  const count = Math.round(Number($('debt-installment-count')?.value) || 0);
  document.querySelectorAll('[data-inst-count]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.instCount) === count);
  });
}

function updateDebtInstallmentPreview() {
  syncInstallmentCountChips();
  const previewEl = $('debt-installment-preview');
  if (!previewEl) return;
  if (state.debtPaymentMode !== 'installment') {
    previewEl.innerHTML = '';
    return;
  }

  const amount = parseRupiahInput($('debt-amount')?.value || '0');
  const count = Math.round(Number($('debt-installment-count')?.value) || 0);
  const interval = $('debt-installment-interval')?.value || 'monthly';
  const startDate = $('debt-installment-start')?.value || addInstallmentIntervalIso(toLocalDateInput(), interval, 1);

  if (count < 2 || count > 120) {
    previewEl.innerHTML = 'Masukkan jumlah cicilan antara <strong>2 sampai 120</strong> kali.';
    return;
  }
  const intervalLabel = getInstallmentIntervalLabel(interval);
  const endDate = addInstallmentIntervalIso(startDate, interval, count - 1);
  if (amount <= 0) {
    previewEl.innerHTML = `${count}x cicilan <strong>${escapeHtml(intervalLabel)}</strong> · Mulai ${escapeHtml(formatShortDateID(startDate))} s.d. ${escapeHtml(formatShortDateID(endDate))}. Isi jumlah total untuk melihat nominal per cicilan.`;
    return;
  }

  const base = Math.floor(amount / count);
  const last = amount - base * (count - 1);
  const lastInfo = last !== base ? ` (terakhir ${formatRupiah(last)})` : '';
  previewEl.innerHTML = `<strong>${count}x cicilan ${escapeHtml(intervalLabel)}</strong> · ${formatRupiah(base)} / cicilan${lastInfo}<br>Mulai ${escapeHtml(formatShortDateID(startDate))} · Estimasi lunas ${escapeHtml(formatShortDateID(endDate))}`;
}

function renderDebtCard(debt, todayIso) {
  const metrics = computeDebtMetrics(debt);
  const status = getDebtStatus(debt, todayIso, metrics);
  const isReceivable = debt.direction === 'receivable';
  const dirClass = isReceivable ? 'is-receivable' : 'is-payable';
  const colorClass = isReceivable ? 'text-income' : 'text-expense';
  const sublabel = isReceivable ? 'Piutang' : 'Hutang';
  const amountText = formatRupiah(metrics.isPaid ? debt.amount : metrics.remaining);
  const schedule = metrics.schedule;
  const hasPayments = metrics.paymentCount > 0 && debt.amount > 0;

  let planChipHtml = '';
  if (schedule) {
    const label = metrics.isPaid
      ? `Lunas ${schedule.count}/${schedule.count} cicilan`
      : `Cicilan ${schedule.paidSlotsCount}/${schedule.count} · ${formatShortRupiah(schedule.baseAmount)}/${schedule.intervalShort}`;
    planChipHtml = `<span class="debt-card-meta-chip">${escapeHtml(label)}</span>`;
  } else if (hasPayments && !metrics.isPaid) {
    planChipHtml = `<span class="debt-card-meta-chip">${metrics.paymentCount}x cicilan dibayar</span>`;
  }

  const progressText = schedule
    ? `${schedule.paidSlotsCount}/${schedule.count} · ${formatShortRupiah(metrics.paid)} / ${formatShortRupiah(debt.amount)}`
    : `${formatShortRupiah(metrics.paid)} / ${formatShortRupiah(debt.amount)}`;
  const progressHtml = (hasPayments || schedule)
    ? `<div class="debt-progress">
        <div class="debt-progress-track"><div class="debt-progress-fill ${dirClass}" style="width:${metrics.paidPct}%;"></div></div>
        <div class="debt-progress-text tabular-nums">${escapeHtml(progressText)}</div>
      </div>`
    : '';

  let footerMeta = `Dipinjam ${formatShortDateID(debt.date)}`;
  if (schedule && schedule.nextSlot) {
    footerMeta = `Cicilan ke-${schedule.nextSlot.index} · Jatuh tempo ${formatShortDateID(schedule.nextSlot.dueDate)}`;
  } else if (debt.dueDate) {
    footerMeta = `Jatuh tempo ${formatShortDateID(debt.dueDate)}`;
  }

  const payBtnLabel = isReceivable ? 'Tagih Cicilan' : 'Bayar Cicilan';

  return `<article class="debt-card ${dirClass}" data-debt-id="${escapeHtml(debt.id)}">
    <div class="debt-card-main" data-debt-open="${escapeHtml(debt.id)}" role="button" tabindex="0" aria-label="Lihat detail ${escapeHtml(debt.person)}">
      <div class="debt-avatar ${dirClass}">${escapeHtml(getPersonInitials(debt.person))}</div>
      <div class="debt-card-body">
        <div class="debt-name-row">
          <span class="debt-name">${escapeHtml(debt.person)}</span>
          <span class="debt-sublabel ${dirClass}">${sublabel}</span>
          ${planChipHtml}
        </div>
        ${debt.note ? `<div class="debt-note">${escapeHtml(debt.note)}</div>` : ''}
        ${progressHtml}
      </div>
      <div class="debt-right">
        <span class="debt-amount tabular-nums ${colorClass}">${amountText}</span>
        <span class="debt-badge ${status.cls}">${escapeHtml(status.label)}</span>
      </div>
    </div>
    ${metrics.isPaid ? '' : `<div class="debt-card-footer">
      <span class="debt-footer-meta">${escapeHtml(footerMeta)}</span>
      <div class="debt-footer-actions">
        <button type="button" class="btn btn-secondary btn-sm debt-pay-btn ${dirClass}" data-debt-pay="${escapeHtml(debt.id)}">${payBtnLabel}</button>
      </div>
    </div>`}
  </article>`;
}

export async function renderDebtsView() {
  const container = $('debt-list');
  if (!container) return;

  const debts = await getAllDebts();
  state.debtsCache = debts;
  syncDebtDirectionButtons();

  const today = toLocalDateInput();
  const monthKey = today.slice(0, 7);
  const weekStart = toLocalDateInput(getMondayOfWeek(today));
  const weekEnd = addDaysIso(weekStart, 6);

  const directionDebts = debts.filter((d) => d.direction === state.debtDirection);
  let unpaidCount = 0;
  let dueWeekCount = 0;
  let paidMonthCount = 0;

  for (const debt of directionDebts) {
    const metrics = computeDebtMetrics(debt);
    if (!metrics.isPaid) {
      unpaidCount += 1;
      if (metrics.effectiveDueDate && metrics.effectiveDueDate >= weekStart && metrics.effectiveDueDate <= weekEnd) {
        dueWeekCount += 1;
      }
    } else {
      const paidDate = getDebtPaidDate(debt);
      if (paidDate && paidDate.slice(0, 7) === monthKey) paidMonthCount += 1;
    }
  }

  $('debt-stat-unpaid').textContent = unpaidCount.toLocaleString('id-ID');
  $('debt-stat-due-week').textContent = dueWeekCount.toLocaleString('id-ID');
  $('debt-stat-paid-month').textContent = paidMonthCount.toLocaleString('id-ID');

  if (directionDebts.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${getIconSvg('swap', 22)}</div>
        <div class="empty-state-title">Belum ada catatan utang</div>
        <div class="empty-state-desc">Catat pinjaman atau cicilan biar nggak lupa.</div>
      </div>`;
    return;
  }

  const sorted = [...directionDebts].sort((a, b) => {
    const sa = getDebtStatus(a, today);
    const sb = getDebtStatus(b, today);
    if (sa.priority !== sb.priority) return sa.priority - sb.priority;
    if (sa.sortDays !== sb.sortDays) return sa.sortDays - sb.sortDays;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  container.innerHTML = sorted.map((debt) => renderDebtCard(debt, today)).join('');
}

function openDebtFormModal(editDebt = null) {
  const isEdit = Boolean(editDebt && editDebt.id);
  $('debt-form-modal-title').textContent = isEdit ? 'Ubah catatan & cicilan' : 'Catat hutang & piutang';
  $('btn-debt-form-submit').textContent = isEdit ? 'Simpan perubahan' : 'Simpan catatan';
  $('debt-form-id').value = isEdit ? editDebt.id : '';
  $('debt-person').value = isEdit ? editDebt.person : '';
  $('debt-amount').value = isEdit ? formatNumberInput(editDebt.amount) : '';
  $('debt-due-date').value = isEdit && editDebt.paymentMode !== 'installment' ? (editDebt.dueDate || '') : '';
  $('debt-note').value = isEdit ? (editDebt.note || '') : '';

  const interval = isEdit && editDebt.installmentInterval ? editDebt.installmentInterval : 'monthly';
  $('debt-installment-interval').value = interval;
  $('debt-installment-count').value = isEdit && editDebt.installmentCount ? String(editDebt.installmentCount) : '3';
  $('debt-installment-start').value = isEdit && editDebt.installmentStartDate
    ? editDebt.installmentStartDate
    : addInstallmentIntervalIso(toLocalDateInput(), interval, 1);

  populateWalletSelects(isEdit ? (editDebt.walletId || '') : null);
  $('debt-wallet').value = isEdit && editDebt.walletId && state.walletsMap.has(editDebt.walletId) ? editDebt.walletId : '';
  setDebtFormDirection(isEdit ? editDebt.direction : state.debtDirection);
  setDebtPaymentMode(isEdit && editDebt.paymentMode === 'installment' ? 'installment' : 'single');
  updateDebtInstallmentPreview();
  openModal('modal-debt-form');
  setTimeout(() => $('debt-person').focus(), 40);
}

async function openDebtDetailModal(id) {
  const debt = await getDebt(id);
  if (!debt) return;
  state.activeDebtDetailId = debt.id;
  renderDebtDetailContent(debt);
  openModal('modal-debt-detail');
}

function renderDebtDetailContent(debt) {
  const detailModal = $('modal-debt-detail');
  const activeBefore = document.activeElement;
  const focusedDeleteId = activeBefore?.closest?.('#debt-detail-body') ? activeBefore.dataset?.debtPayDel || null : null;
  const metrics = computeDebtMetrics(debt);
  const status = getDebtStatus(debt);
  const today = toLocalDateInput();
  const isReceivable = debt.direction === 'receivable';
  const dirClass = isReceivable ? 'is-receivable' : 'is-payable';
  const colorClass = isReceivable ? 'text-income' : 'text-expense';
  const walletName = debt.walletId ? (state.walletsMap.get(debt.walletId)?.name || 'Dompet') : 'Tidak terkait dompet';
  const paymentCount = metrics.paymentCount;
  const schedule = metrics.schedule;
  const trashSvg = getIconSvg('trash', 14);

  // Assign sequential installment numbers chronologically, then display newest first
  const paymentsAsc = [...(debt.payments || [])].sort(
    (a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0)
  );
  let runningPaid = 0;
  const paymentsAnnotated = paymentsAsc.map((p, idx) => {
    runningPaid += Number(p.amount) || 0;
    const isFinal = runningPaid >= metrics.amount && metrics.amount > 0;
    const seqLabel = isFinal && idx === 0 && !schedule
      ? 'Pelunasan'
      : `Cicilan ke-${idx + 1}${isFinal ? ' · Lunas' : ''}`;
    return { ...p, seqLabel, isFinal };
  });
  const paymentsDisplay = paymentsAnnotated.reverse();

  const historyHtml = paymentsDisplay.length > 0
    ? paymentsDisplay
        .map((p) => {
          const pWallet = p.walletId ? (state.walletsMap.get(p.walletId)?.name || 'Dompet') : '-';
          const txNote = p.txId ? `Dicatat di Transaksi (${pWallet})` : 'Tidak dicatat di Transaksi';
          return `<div class="debt-payment-row">
            <div class="debt-payment-main">
              <div class="debt-payment-title-row">
                <span class="debt-payment-amount tabular-nums">${formatRupiah(p.amount)}</span>
                <span class="debt-payment-tag${p.isFinal ? ' is-final' : ''}">${escapeHtml(p.seqLabel)}</span>
              </div>
              ${p.note ? `<div class="debt-payment-note">${escapeHtml(p.note)}</div>` : ''}
              <div class="debt-payment-meta">${escapeHtml(txNote)}</div>
            </div>
            <div class="debt-payment-right">
              <span class="debt-payment-date">${escapeHtml(formatShortDateID(p.date))}</span>
              <button type="button" class="debt-payment-del" data-debt-pay-del="${escapeHtml(p.id)}" title="Hapus pembayaran" aria-label="Hapus pembayaran">${trashSvg}</button>
            </div>
          </div>`;
        })
        .join('')
    : '<p class="section-subtitle">Belum ada pembayaran cicilan.</p>';

  const scheduleHtml = schedule
    ? `<div>
        <div class="settings-section-label">Jadwal cicilan (${schedule.paidSlotsCount}/${schedule.count} · ${escapeHtml(schedule.intervalLabel)})</div>
        <div class="debt-schedule-list">
          ${schedule.items.map((slot) => {
            const isNext = schedule.nextSlot && schedule.nextSlot.index === slot.index;
            const isOverdue = slot.status !== 'paid' && slot.dueDate < today;
            const rowCls = slot.status === 'paid'
              ? 'is-paid'
              : (isOverdue ? 'is-overdue' : (isNext ? 'is-next' : ''));
            let statusText = 'Menunggu';
            let statusCls = '';
            if (slot.status === 'paid') {
              statusText = 'Dibayar';
              statusCls = 'is-paid';
            } else if (slot.status === 'partial') {
              statusText = `Sebagian · sisa ${formatShortRupiah(slot.remainingInSlot)}`;
              statusCls = isOverdue ? 'is-overdue' : 'is-partial';
            } else if (isOverdue) {
              statusText = `Telat ${Math.max(1, daysBetweenIso(slot.dueDate, today))} hari`;
              statusCls = 'is-overdue';
            } else if (isNext) {
              statusText = 'Berikutnya';
            }
            return `<div class="debt-schedule-row ${rowCls}">
              <div class="debt-schedule-left">
                <span class="debt-schedule-title">Cicilan ke-${slot.index}</span>
                <span class="debt-schedule-date">${escapeHtml(formatShortDateID(slot.dueDate))}</span>
              </div>
              <div class="debt-schedule-right">
                <span class="debt-schedule-amount tabular-nums">${formatRupiah(slot.amount)}</span>
                <span class="debt-schedule-status ${statusCls}">${escapeHtml(statusText)}</span>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`
    : '';

  $('debt-detail-title').textContent = debt.person;
  $('debt-detail-direction').textContent = isReceivable
    ? 'Piutang: orang utang ke saya'
    : 'Hutang: saya utang ke orang';

  const dueDateLabel = metrics.effectiveDueDate ? formatDateID(metrics.effectiveDueDate) : 'Tidak ada';
  const dueTitleLabel = schedule && schedule.nextSlot
    ? `Jatuh tempo ke-${schedule.nextSlot.index}`
    : 'Jatuh tempo';

  $('debt-detail-body').innerHTML = `
    <div class="debt-detail-hero">
      <span class="debt-detail-tag ${dirClass}">${isReceivable ? 'Piutang · Orang utang ke saya' : 'Hutang · Saya utang ke orang'}</span>
      <span class="debt-detail-caption">${metrics.isPaid ? 'Sudah lunas' : 'Sisa belum dibayar'}</span>
      <span class="debt-detail-remaining tabular-nums ${colorClass}">${formatRupiah(metrics.remaining)}</span>
      <span class="debt-detail-original">Dari total ${formatRupiah(debt.amount)}${paymentCount > 0 ? ` · ${escapeHtml(formatShortRupiah(metrics.paid))} sudah dibayar` : ''}</span>
      ${(paymentCount > 0 || schedule) ? `<div class="debt-progress">
        <div class="debt-progress-track"><div class="debt-progress-fill ${dirClass}" style="width:${metrics.paidPct}%;"></div></div>
        <div class="debt-progress-text tabular-nums">${schedule ? `${schedule.paidSlotsCount}/${schedule.count} cicilan · ` : ''}${escapeHtml(formatShortRupiah(metrics.paid))} / ${escapeHtml(formatShortRupiah(debt.amount))}</div>
      </div>` : ''}
      <div class="debt-detail-meta">
        <div class="debt-detail-meta-item">
          <span class="debt-detail-meta-label">Status</span>
          <span class="debt-detail-meta-value">${escapeHtml(status.label)}</span>
        </div>
        <div class="debt-detail-meta-item">
          <span class="debt-detail-meta-label">${escapeHtml(dueTitleLabel)}</span>
          <span class="debt-detail-meta-value">${escapeHtml(dueDateLabel)}</span>
        </div>
        <div class="debt-detail-meta-item">
          <span class="debt-detail-meta-label">Tanggal pinjam</span>
          <span class="debt-detail-meta-value">${escapeHtml(formatDateID(debt.date))}</span>
        </div>
        <div class="debt-detail-meta-item">
          <span class="debt-detail-meta-label">Skema</span>
          <span class="debt-detail-meta-value">${schedule ? `${schedule.count}x Cicilan ${escapeHtml(schedule.intervalLabel)}` : 'Sekali bayar / fleksibel'}</span>
        </div>
        <div class="debt-detail-meta-item is-wide">
          <span class="debt-detail-meta-label">Dompet</span>
          <span class="debt-detail-meta-value">${escapeHtml(walletName)}</span>
        </div>
        ${debt.note ? `<div class="debt-detail-meta-item is-wide">
          <span class="debt-detail-meta-label">Catatan</span>
          <span class="debt-detail-meta-value">${escapeHtml(debt.note)}</span>
        </div>` : ''}
      </div>
    </div>
    ${scheduleHtml}
    <div>
      <div class="settings-section-label">Riwayat pembayaran (${paymentCount})</div>
      <div class="debt-payment-history">${historyHtml}</div>
    </div>`;

  const payBtn = $('btn-debt-detail-pay');
  payBtn.disabled = metrics.isPaid;
  payBtn.textContent = metrics.isPaid
    ? 'Sudah lunas'
    : (isReceivable ? 'Tagih cicilan' : 'Bayar cicilan');
  payBtn.dataset.debtId = debt.id;
  const editBtn = $('btn-debt-detail-edit');
  if (editBtn) editBtn.dataset.debtId = debt.id;
  const deleteBtn = $('btn-debt-detail-delete');
  deleteBtn.dataset.debtId = debt.id;

  if (detailModal?.classList.contains('is-open')) {
    let restored = false;
    if (focusedDeleteId) {
      const btn = detailModal.querySelector(`[data-debt-pay-del="${CSS.escape(focusedDeleteId)}"]`);
      restored = tryFocus(btn);
    }
    if (!restored) {
      restored = activeBefore && detailModal.contains(activeBefore) && tryFocus(activeBefore);
    }
    if (!restored) {
      const fallback = !payBtn.disabled ? payBtn : editBtn || deleteBtn;
      tryFocus(fallback);
    }
  }
}

function buildQuickPayPresets(debt, metrics) {
  const remaining = metrics.remaining;
  if (remaining <= 0) return [];
  const presets = [];
  const seen = new Set();
  const pushPreset = (label, value) => {
    const amt = Math.min(remaining, Math.max(0, Math.round(value)));
    if (amt <= 0 || seen.has(amt)) return;
    seen.add(amt);
    presets.push({ label, amount: amt });
  };

  if (metrics.schedule && metrics.schedule.nextSlot) {
    const nextAmt = metrics.schedule.nextSlot.remainingInSlot;
    pushPreset(`1x (${formatShortRupiah(nextAmt)})`, nextAmt);
    const nextIdx = metrics.schedule.nextSlot.index;
    const secondSlot = metrics.schedule.items[nextIdx];
    if (secondSlot) {
      pushPreset(`2x (${formatShortRupiah(nextAmt + secondSlot.amount)})`, nextAmt + secondSlot.amount);
    }
    pushPreset('50%', Math.round(remaining * 0.5));
    pushPreset('Lunas', remaining);
  } else {
    pushPreset('25%', Math.round(remaining * 0.25));
    pushPreset('50%', Math.round(remaining * 0.5));
    pushPreset('75%', Math.round(remaining * 0.75));
    pushPreset('Lunas', remaining);
  }

  return presets;
}

function renderDebtPayQuickChips(debt, metrics) {
  const container = $('debt-pay-quick-amounts');
  if (!container) return;
  const presets = buildQuickPayPresets(debt, metrics);
  container.innerHTML = presets
    .map(
      (p) => `<button type="button" class="debt-quick-chip" data-pay-preset="${p.amount}">${escapeHtml(p.label)}</button>`
    )
    .join('');
}

function syncDebtPayLivePreview() {
  const debt = state.paymentDebtSnapshot;
  if (!debt) return;
  const metrics = computeDebtMetrics(debt);
  const amount = parseRupiahInput($('debt-pay-amount')?.value || '0');
  const afterEl = $('debt-pay-after-hint');
  const submitBtn = $('btn-debt-pay-submit');
  const isReceivable = debt.direction === 'receivable';

  document.querySelectorAll('[data-pay-preset]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.payPreset) === amount && amount > 0);
  });

  if (afterEl) {
    afterEl.className = 'debt-pay-after-hint';
    if (amount <= 0) {
      afterEl.textContent = '';
    } else if (amount > metrics.remaining) {
      afterEl.textContent = `Melebihi sisa ${formatRupiah(metrics.remaining)}`;
      afterEl.classList.add('is-error');
    } else if (amount === metrics.remaining) {
      afterEl.textContent = 'Status setelah bayar: Lunas';
      afterEl.classList.add('is-paid-off');
    } else {
      afterEl.textContent = `Sisa setelah bayar: ${formatRupiah(metrics.remaining - amount)}`;
    }
  }

  if (submitBtn) {
    if (amount === metrics.remaining && amount > 0) {
      submitBtn.textContent = isReceivable ? 'Terima Pelunasan' : 'Lunasi Sekarang';
    } else {
      submitBtn.textContent = isReceivable ? 'Tagih cicilan' : 'Bayar cicilan';
    }
  }
}

function setDebtPayModalMode(mode) {
  const debt = state.paymentDebtSnapshot;
  const next = mode === 'full' ? 'full' : 'installment';
  state.debtPayModalMode = next;
  document.querySelectorAll('[data-debt-pay-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.debtPayMode === next);
  });
  syncRadioGroupAria('[data-debt-pay-mode]');
  if (!debt) return;
  const metrics = computeDebtMetrics(debt);
  const amountInput = $('debt-pay-amount');
  if (!amountInput) return;

  if (next === 'full') {
    amountInput.value = formatNumberInput(metrics.remaining);
  } else if (metrics.schedule && metrics.schedule.nextSlot) {
    amountInput.value = formatNumberInput(metrics.schedule.nextSlot.remainingInSlot);
  } else if (parseRupiahInput(amountInput.value) === metrics.remaining) {
    amountInput.value = '';
  }
  syncDebtPayLivePreview();
}

async function openDebtPaymentModal(debtId, initialMode = 'installment') {
  const debt = await getDebt(debtId);
  if (!debt) return;
  const metrics = computeDebtMetrics(debt);
  if (metrics.isPaid) {
    showToast('Catatan ini sudah lunas.', 'error');
    return;
  }

  state.paymentDebtId = debt.id;
  state.paymentDebtSnapshot = debt;
  populateWalletSelects(debt.walletId || null);

  const isReceivable = debt.direction === 'receivable';
  const nextNum = metrics.paymentCount + 1;
  const planSuffix = metrics.schedule ? ` (Cicilan ke-${metrics.schedule.nextSlot?.index || nextNum}/${metrics.schedule.count})` : ` (Cicilan ke-${nextNum})`;

  $('debt-pay-title').textContent = isReceivable ? `Tagih ${debt.person}` : `Bayar ${debt.person}`;
  $('debt-pay-subtitle').textContent = `Sisa ${formatRupiah(metrics.remaining)} dari ${formatRupiah(debt.amount)}${planSuffix}`;
  $('debt-pay-remaining-hint').textContent = `Maksimal ${formatRupiah(metrics.remaining)}`;
  $('debt-pay-amount').value = '';
  $('debt-pay-date').value = toLocalDateInput();
  $('debt-pay-note').value = '';
  $('debt-pay-note').placeholder = `Contoh: Cicilan ke-${metrics.schedule?.nextSlot?.index || nextNum} via transfer`;
  $('debt-pay-record-tx').checked = true;
  $('debt-pay-check-desc').textContent = isReceivable
    ? 'Cicilan piutang otomatis dicatat sebagai pemasukan dan menambah saldo dompet.'
    : 'Cicilan hutang otomatis dicatat sebagai pengeluaran dan mengurangi saldo dompet.';

  renderDebtPayQuickChips(debt, metrics);
  setDebtPayModalMode(initialMode);
  openModal('modal-debt-payment');
  setTimeout(() => $('debt-pay-amount').focus(), 40);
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
    let html = '<div class="cal-weekdays" aria-hidden="true"><span>SEN</span><span>SEL</span><span>RAB</span><span>KAM</span><span>JUM</span><span>SAB</span><span>MIN</span></div>';
    html += '<div class="cal-days-grid">';

    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + i);
      const iso = toLocalDateInput(cellDate);
      const isOutside = cellDate.getMonth() !== state.txCalMonth;
      const hasTx = txDatesSet.has(iso);
      const isSelected = iso === period.start || iso === period.end;
      const isInRange = !isSelected && iso > period.start && iso < period.end;

      let cls = 'cal-day';
      if (isOutside) cls += ' is-outside';
      if (isSelected) cls += ' is-selected';
      else if (isInRange) cls += ' is-in-range';

      const ariaBits = [formatDateID(iso)];
      if (hasTx) ariaBits.push('ada transaksi');
      if (isSelected) ariaBits.push('dipilih');
      else if (isInRange) ariaBits.push('dalam rentang');

      html += `<button type="button" class="${cls}" data-pick-date="${iso}" aria-label="${escapeHtml(ariaBits.join(', '))}"${isSelected ? ' aria-current="date"' : ''}>
        <span>${cellDate.getDate()}</span>
        ${hasTx ? '<span class="cal-dot" aria-hidden="true"></span>' : '<span style="height:4px;" aria-hidden="true"></span>'}
      </button>`;
    }

    html += '</div>';
    html += '<div class="cal-legend"><span class="cal-dot" aria-hidden="true"></span><span>Titik menandai tanggal yang memiliki transaksi.</span></div>';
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

  $('tx-count-label').textContent = `Semua transaksi (${filtered.length.toLocaleString('id-ID')})`;
  $('btn-reset-filter').hidden = !hasActiveFilters();
  renderTransactionsSlice();
  syncUrlState();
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
  renderBarChartTable(trend, repY, repM - 1);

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
  syncUrlState();
}

function renderBarChartTable(trend, year, monthIndex) {
  const host = $('bar-chart-summary');
  if (!host) return;
  const monthLabel = formatMonthYearID(year, monthIndex);
  const rows = trend.labels
    .map((_, idx) => `<tr><td>${idx + 1}</td><td>${formatRupiah(trend.income[idx])}</td><td>${formatRupiah(trend.expense[idx])}</td></tr>`)
    .join('');
  host.innerHTML = `<table>
    <caption>Tren harian ${escapeHtml(monthLabel)}</caption>
    <thead><tr><th scope="col">Tanggal</th><th scope="col">Pemasukan</th><th scope="col">Pengeluaran</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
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

function switchSettingsTab(tab, { syncUrl = true } = {}) {
  state.settingsTab = tab;
  try {
    sessionStorage.setItem('dompet_settings_tab', tab);
  } catch {
    // Ignore storage errors
  }
  document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.settingsTab === tab);
  });
  syncRadioGroupAria('[data-settings-tab]');
  document.querySelectorAll('.settings-panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === `settings-panel-${tab}`);
  });
  if (syncUrl && state.activeView === 'settings') syncUrlState();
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
    lastStatus.textContent = `Snapshot cadangan terakhir: ${dt} (${snapshots[0].txCount} transaksi${snapshots[0].debtCount ? `, ${snapshots[0].debtCount} utang` : ''}).`;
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
          <div class="setting-desc">${escapeHtml(dt)} &middot; ${snap.txCount} transaksi${snap.debtCount ? ` &middot; ${snap.debtCount} utang` : ''}</div>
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

const modalStack = [];
const modalOpeners = new Map();

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
  )).filter((el) => el.getClientRects().length > 0 && el.getAttribute('tabindex') !== '-1' && !el.hasAttribute('inert') && el.getAttribute('aria-hidden') !== 'true');
}

function setBackgroundInert(el, inert) {
  if (!el) return;
  if (inert) {
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
  } else {
    el.removeAttribute('inert');
    el.removeAttribute('aria-hidden');
  }
}

function syncModalEnvironment() {
  const top = modalStack[modalStack.length - 1] || null;
  document.body.classList.toggle('modal-open', modalStack.length > 0);
  setBackgroundInert(document.querySelector('.app-layout'), Boolean(top));
  setBackgroundInert(document.querySelector('.bottom-nav'), Boolean(top));
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    if (top && backdrop.classList.contains('is-open')) {
      setBackgroundInert(backdrop, backdrop !== top);
    } else {
      backdrop.removeAttribute('inert');
      backdrop.removeAttribute('aria-hidden');
    }
  });
}

function getOpenerFallbackSelector(el) {
  if (!(el instanceof Element)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const dataAttrs = ['data-debt-open', 'data-debt-pay', 'data-edit-cat', 'data-edit-wallet'];
  for (const attr of dataAttrs) {
    if (el.hasAttribute(attr)) return `[${attr}="${CSS.escape(el.getAttribute(attr))}"]`;
  }
  return null;
}

function tryFocus(el) {
  if (!(el instanceof HTMLElement) || !document.contains(el) || el.disabled) return false;
  if (!el.getClientRects().length) return false;
  el.focus();
  return document.activeElement === el;
}

function openModal(id) {
  const backdrop = $(id);
  if (!backdrop) return;
  const active = document.activeElement;
  const openerEl = active instanceof HTMLElement ? active : null;
  modalOpeners.set(id, { el: openerEl, fallback: getOpenerFallbackSelector(openerEl) });
  if (!modalStack.includes(backdrop)) modalStack.push(backdrop);
  backdrop.classList.add('is-open');
  syncModalEnvironment();
  const focusables = getFocusableElements(backdrop);
  const target = focusables.find((el) => el.matches('input, select, textarea')) || focusables[0];
  if (target && !backdrop.contains(document.activeElement)) target.focus();
}

function closeModal(id) {
  const backdrop = $(id);
  if (!backdrop) return;
  if (id === 'modal-ocr') ocrScanSeq += 1;
  backdrop.classList.remove('is-open');
  const idx = modalStack.indexOf(backdrop);
  if (idx >= 0) modalStack.splice(idx, 1);
  syncModalEnvironment();

  const record = modalOpeners.get(id) || null;
  modalOpeners.delete(id);
  const opener = record?.el || null;
  const fallback = record?.fallback || null;
  const newTop = modalStack[modalStack.length - 1] || null;

  if (newTop) {
    if (opener && newTop.contains(opener) && tryFocus(opener)) return;
    const target = getFocusableElements(newTop)[0];
    if (target) target.focus();
    return;
  }

  if (opener && tryFocus(opener)) return;
  if (fallback) {
    const replacement = document.querySelector(fallback);
    if (replacement && tryFocus(replacement)) return;
  }
}

function setTxModalType(type, selectedCatId = null) {
  state.txModalType = type;
  document.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.txType === type);
  });
  syncRadioGroupAria('[data-tx-type]');
  renderTxCategoryChips(type, selectedCatId);
}

let ocrScanSeq = 0;

function openOcrModal() {
  ocrScanSeq += 1;
  state.lastOcrResult = null;
  $('ocr-preview-wrap').hidden = true;
  $('ocr-preview-img').removeAttribute('src');
  $('ocr-progress-wrap').hidden = true;
  $('ocr-progress-text').textContent = 'Memproses gambar...';
  $('ocr-progress-bar').style.transform = 'scaleX(0)';
  $('ocr-result-card').hidden = true;
  $('btn-ocr-apply').hidden = true;
  openModal('modal-ocr');
}

async function handleOcrFileSelected(file) {
  if (!file) return;
  const scanId = ++ocrScanSeq;
  const previewUrl = URL.createObjectURL(file);
  $('ocr-preview-img').src = previewUrl;
  $('ocr-preview-wrap').hidden = false;
  $('ocr-progress-wrap').hidden = false;
  $('ocr-result-card').hidden = true;
  $('btn-ocr-apply').hidden = true;

  try {
    const parsed = await scanReceiptFile(file, state.categories, (pct, text) => {
      if (scanId !== ocrScanSeq) return;
      const pctClamped = Math.max(0, Math.min(100, Number(pct) || 0));
      $('ocr-progress-bar').style.transform = `scaleX(${pctClamped / 100})`;
      $('ocr-progress-text').textContent = text;
    });
    if (scanId !== ocrScanSeq) return;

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
    if (scanId !== ocrScanSeq) return;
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
  else if (state.activeView === 'debts') renderDebtsView();
}

/* ==================== Event Binding ==================== */

export function bindUIEvents() {
  hydrateStaticIcons();
  startLiveClock();
  bindSwipeNavigation();
  syncRadioGroupAria();

  // Navigation (real links, JS enhanced; modifier clicks keep native new-tab behavior)
  document.querySelectorAll('.sidebar-nav-item, .nav-item').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      switchView(link.dataset.view);
    });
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
    syncRadioGroupAria('[data-tx-period]');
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
      syncRadioGroupAria('[data-tx-period]');
      renderTransactionsView();
    });
  });

  window.addEventListener('hashchange', handleLocationChange);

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

  // Hutang & Piutang
  const bindDebtEl = (id, eventName, handler) => {
    const el = $(id);
    if (el) el.addEventListener(eventName, handler);
  };

  bindDebtEl('dash-debts-card', 'click', () => switchView('debts'));
  bindDebtEl('btn-debts-back', 'click', () => switchView('dashboard'));
  bindDebtEl('btn-debt-add', 'click', () => openDebtFormModal());

  document.querySelectorAll('[data-debt-direction]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.debtDirection = btn.dataset.debtDirection === 'payable' ? 'payable' : 'receivable';
      renderDebtsView();
    });
  });

  document.querySelectorAll('[data-debt-form-direction]').forEach((btn) => {
    btn.addEventListener('click', () => setDebtFormDirection(btn.dataset.debtFormDirection));
  });

  document.querySelectorAll('[data-debt-payment-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setDebtPaymentMode(btn.dataset.debtPaymentMode));
  });

  document.querySelectorAll('[data-inst-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('debt-installment-count');
      if (input) input.value = btn.dataset.instCount;
      updateDebtInstallmentPreview();
    });
  });

  document.querySelectorAll('[data-debt-pay-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setDebtPayModalMode(btn.dataset.debtPayMode));
  });

  bindDebtEl('debt-amount', 'input', (e) => {
    e.target.value = formatNumberInput(e.target.value);
    updateDebtInstallmentPreview();
  });

  bindDebtEl('debt-installment-count', 'input', updateDebtInstallmentPreview);
  bindDebtEl('debt-installment-interval', 'change', updateDebtInstallmentPreview);
  bindDebtEl('debt-installment-start', 'change', updateDebtInstallmentPreview);

  bindDebtEl('debt-pay-amount', 'input', (e) => {
    e.target.value = formatNumberInput(e.target.value);
    const debt = state.paymentDebtSnapshot;
    if (debt) {
      const metrics = computeDebtMetrics(debt);
      const val = parseRupiahInput(e.target.value);
      const nextMode = val > 0 && val === metrics.remaining ? 'full' : 'installment';
      state.debtPayModalMode = nextMode;
      document.querySelectorAll('[data-debt-pay-mode]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.debtPayMode === nextMode);
      });
      syncRadioGroupAria('[data-debt-pay-mode]');
    }
    syncDebtPayLivePreview();
  });

  bindDebtEl('debt-pay-quick-amounts', 'click', (e) => {
    const chip = e.target.closest('[data-pay-preset]');
    if (!chip) return;
    const presetAmt = Number(chip.dataset.payPreset) || 0;
    const input = $('debt-pay-amount');
    if (input) input.value = formatNumberInput(presetAmt);
    const debt = state.paymentDebtSnapshot;
    if (debt) {
      const metrics = computeDebtMetrics(debt);
      const nextMode = presetAmt === metrics.remaining ? 'full' : 'installment';
      state.debtPayModalMode = nextMode;
      document.querySelectorAll('[data-debt-pay-mode]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.debtPayMode === nextMode);
      });
      syncRadioGroupAria('[data-debt-pay-mode]');
    }
    syncDebtPayLivePreview();
  });

  bindDebtEl('debt-list', 'click', async (e) => {
    const payBtn = e.target.closest('[data-debt-pay]');
    if (payBtn) {
      e.stopPropagation();
      await openDebtPaymentModal(payBtn.dataset.debtPay);
      return;
    }
    const openEl = e.target.closest('[data-debt-open]');
    if (openEl) await openDebtDetailModal(openEl.dataset.debtOpen);
  });

  bindDebtEl('debt-list', 'keydown', async (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const openEl = e.target.closest('[data-debt-open]');
    if (!openEl) return;
    e.preventDefault();
    await openDebtDetailModal(openEl.dataset.debtOpen);
  });

  bindDebtEl('form-debt', 'submit', async (e) => {
    e.preventDefault();
    const editId = $('debt-form-id').value.trim();
    const person = $('debt-person').value.trim();
    if (!person) {
      showToast('Isi nama orang lebih dulu.', 'error');
      return;
    }
    const amount = parseRupiahInput($('debt-amount').value);
    if (amount <= 0) {
      showToast('Masukkan jumlah lebih dari Rp 0.', 'error');
      return;
    }

    const isInstallment = state.debtPaymentMode === 'installment';
    let installmentCount = null;
    let installmentInterval = null;
    let installmentStartDate = null;

    if (isInstallment) {
      installmentCount = Math.round(Number($('debt-installment-count').value) || 0);
      if (installmentCount < 2 || installmentCount > 120) {
        showToast('Jumlah cicilan harus antara 2 sampai 120 kali.', 'error');
        return;
      }
      installmentInterval = $('debt-installment-interval').value || 'monthly';
      installmentStartDate = $('debt-installment-start').value || addInstallmentIntervalIso(toLocalDateInput(), installmentInterval, 1);
    }

    const direction = state.debtFormDirection;
    const payload = {
      direction,
      person,
      amount,
      walletId: $('debt-wallet').value || null,
      dueDate: isInstallment ? installmentStartDate : ($('debt-due-date').value || null),
      paymentMode: isInstallment ? 'installment' : 'single',
      installmentCount,
      installmentInterval,
      installmentStartDate,
      note: $('debt-note').value
    };

    if (editId) {
      const existing = await getDebt(editId);
      if (!existing) {
        showToast('Catatan tidak ditemukan.', 'error');
        return;
      }
      const existingPaid = (existing.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
      if (amount < existingPaid) {
        showToast(`Jumlah tidak boleh kurang dari yang sudah dibayar (${formatRupiah(existingPaid)}).`, 'error');
        return;
      }
      await saveDebt({
        ...existing,
        ...payload,
        id: existing.id,
        date: existing.date,
        payments: existing.payments || [],
        createdAt: existing.createdAt
      });
      state.debtDirection = direction;
      closeModal('modal-debt-form');
      showToast('Catatan & skema cicilan diperbarui.', 'success');
      if ($('modal-debt-detail')?.classList.contains('is-open') && state.activeDebtDetailId === existing.id) {
        const updated = await getDebt(existing.id);
        if (updated) renderDebtDetailContent(updated);
      }
      refreshActiveView();
      return;
    }

    await addDebt({
      id: generateId('debt'),
      ...payload,
      date: toLocalDateInput(),
      payments: []
    });

    state.debtDirection = direction;
    closeModal('modal-debt-form');
    showToast(isInstallment ? 'Catatan cicilan disimpan.' : 'Catatan utang disimpan.', 'success');
    refreshActiveView();
  });

  bindDebtEl('btn-debt-detail-pay', 'click', async () => {
    const id = $('btn-debt-detail-pay').dataset.debtId || state.activeDebtDetailId;
    if (id) await openDebtPaymentModal(id);
  });

  bindDebtEl('btn-debt-detail-edit', 'click', async () => {
    const id = $('btn-debt-detail-edit').dataset.debtId || state.activeDebtDetailId;
    if (!id) return;
    const debt = await getDebt(id);
    if (!debt) return;
    openDebtFormModal(debt);
  });

  bindDebtEl('debt-detail-body', 'click', async (e) => {
    const delBtn = e.target.closest('[data-debt-pay-del]');
    if (!delBtn) return;
    const paymentId = delBtn.dataset.debtPayDel;
    const debtId = state.activeDebtDetailId;
    if (!paymentId || !debtId) return;

    const debt = await getDebt(debtId);
    if (!debt) return;
    const target = (debt.payments || []).find((p) => p.id === paymentId);
    if (!target) return;

    const hasLinkedTx = Boolean(target.txId);
    const ok = await askConfirm({
      title: 'Hapus Pembayaran Cicilan?',
      message: `Yakin ingin menghapus pembayaran sebesar ${formatRupiah(target.amount)}?${hasLinkedTx ? ' Transaksi terkait di menu Transaksi juga akan dihapus agar saldo dompet tetap akurat.' : ''}`
    });
    if (!ok) return;

    if (target.txId) {
      const linkedTx = await getTransaction(target.txId);
      if (linkedTx) await deleteTransaction(target.txId);
    }

    const nextPayments = (debt.payments || []).filter((p) => p.id !== paymentId);
    await saveDebt({ ...debt, payments: nextPayments });
    showToast('Pembayaran cicilan dihapus.');
    const updated = await getDebt(debt.id);
    if (updated) renderDebtDetailContent(updated);
    refreshActiveView();
  });

  bindDebtEl('btn-debt-detail-delete', 'click', async () => {
    const id = $('btn-debt-detail-delete').dataset.debtId || state.activeDebtDetailId;
    if (!id) return;
    const debt = await getDebt(id);
    if (!debt) return;
    const ok = await askConfirm({
      title: 'Hapus Catatan Utang?',
      message: `Yakin ingin menghapus catatan ${debt.direction === 'receivable' ? 'piutang' : 'hutang'} "${debt.person}"? Transaksi yang sudah tercatat di Transaksi tidak ikut terhapus.`
    });
    if (!ok) return;
    await deleteDebt(id);
    closeModal('modal-debt-detail');
    state.activeDebtDetailId = null;
    showToast('Catatan utang dihapus.');
    refreshActiveView();
  });

  bindDebtEl('form-debt-payment', 'submit', async (e) => {
    e.preventDefault();
    const debt = await getDebt(state.paymentDebtId);
    if (!debt) return;
    const metrics = computeDebtMetrics(debt);
    const amount = parseRupiahInput($('debt-pay-amount').value);
    if (amount <= 0) {
      showToast('Masukkan nominal lebih dari Rp 0.', 'error');
      return;
    }
    if (amount > metrics.remaining) {
      showToast(`Nominal melebihi sisa ${formatRupiah(metrics.remaining)}.`, 'error');
      return;
    }

    const date = $('debt-pay-date').value || toLocalDateInput();
    const walletId = $('debt-pay-wallet').value || debt.walletId || state.wallets[0]?.id || DEFAULT_WALLET_ID;
    const note = ($('debt-pay-note')?.value || '').trim();
    const recordTx = $('debt-pay-record-tx').checked;
    const isFullPayoff = amount === metrics.remaining;
    const nextPayNum = metrics.paymentCount + 1;
    let txId = null;

    if (recordTx) {
      const isReceivable = debt.direction === 'receivable';
      const type = isReceivable ? 'income' : 'expense';
      const preferredCatId = isReceivable ? 'cat_inc_other' : 'cat_exp_other';
      const category = state.categories.find((c) => c.id === preferredCatId)
        || state.categories.find((c) => c.type === type);

      const baseTarget = isReceivable ? `piutang dari ${debt.person}` : `utang ke ${debt.person}`;
      let txNote;
      if (isFullPayoff && nextPayNum === 1 && !metrics.schedule) {
        txNote = `Pelunasan ${baseTarget}`;
      } else {
        const tenorSuffix = metrics.schedule ? `/${metrics.schedule.count}` : '';
        txNote = `Cicilan ke-${nextPayNum}${tenorSuffix} ${baseTarget}${isFullPayoff ? ' (Lunas)' : ''}`;
      }
      if (note) txNote += ` (${note})`;

      const tx = await addTransaction({
        id: generateId('tx'),
        type,
        amount,
        walletId,
        categoryId: category ? category.id : preferredCatId,
        date,
        time: toLocalTimeInput(),
        note: txNote
      });
      txId = tx.id;
    }

    const payment = {
      id: generateId('dp'),
      amount,
      date,
      walletId: recordTx ? walletId : (debt.walletId || null),
      txId,
      note,
      recordTransaction: recordTx,
      createdAt: Date.now()
    };
    await saveDebt({ ...debt, payments: [...(debt.payments || []), payment] });

    closeModal('modal-debt-payment');
    state.paymentDebtSnapshot = null;
    if (isFullPayoff) {
      showToast(recordTx ? 'Catatan lunas & tercatat di Transaksi.' : 'Catatan berhasil dilunasi.', 'success');
    } else {
      showToast(recordTx ? 'Cicilan dicatat dan masuk ke Transaksi.' : 'Cicilan berhasil dicatat.', 'success');
    }

    const detailOpen = $('modal-debt-detail')?.classList.contains('is-open');
    if (detailOpen && state.activeDebtDetailId === debt.id) {
      const updated = await getDebt(debt.id);
      if (updated) renderDebtDetailContent(updated);
    }
    refreshActiveView();
  });

  // Modal Close Handlers
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target !== backdrop) return;
      if (backdrop.querySelector('form')) return;
      if (backdrop.id === 'modal-confirm') return;
      closeModal(backdrop.id);
    });
  });

  window.addEventListener('keydown', (e) => {
    const topModal = modalStack[modalStack.length - 1] || null;

    if (e.key === 'Escape' && topModal) {
      if (topModal.id === 'modal-confirm') {
        resolveConfirm(false);
        return;
      }
      closeModal(topModal.id);
      return;
    }

    if (e.key === 'Tab' && topModal) {
      const focusables = getFocusableElements(topModal);
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!topModal.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      const radio = e.target.closest?.('[role="radio"]');
      if (!radio) return;
      const group = radio.closest('[role="radiogroup"]');
      if (!group) return;
      const radios = Array.from(group.querySelectorAll('[role="radio"]')).filter((el) => !el.disabled && el.getClientRects().length > 0);
      if (radios.length < 2) return;
      const idx = radios.indexOf(radio);
      if (idx < 0) return;
      e.preventDefault();
      let nextIdx = idx;
      if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = radios.length - 1;
      else {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        nextIdx = (idx + dir + radios.length) % radios.length;
      }
      radios[nextIdx].click();
      radios[nextIdx].focus();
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
