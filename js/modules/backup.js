/**
 * Auto-Backup Engine, File System Access API, Local Restore Points,
 * Manual JSON Export/Import & CSV Export
 */

import {
  BACKUP_SCHEMA_VERSION,
  MAX_RESTORE_SNAPSHOTS,
  toLocalDateInput
} from '../utils/constants.js';
import {
  getAllTransactions,
  getAllCategories,
  getAllWallets,
  getAllDebts,
  getSetting,
  setSetting,
  replaceAllData
} from '../db/db.js';

const KEY_BACKUP_CONFIG = 'backup_config';
const KEY_BACKUP_DIR_HANDLE = 'backup_dir_handle';
const KEY_RESTORE_SNAPSHOTS = 'restore_snapshots';

export const DEFAULT_BACKUP_CONFIG = {
  frequency: 'off', // 'off' | 'daily' | 'weekly' | 'monthly'
  lastBackupAt: null,
  lastBackupDate: null,
  lastBackupMethod: null
};

export function supportsFileSystemAccess() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function getBackupConfig() {
  const saved = await getSetting(KEY_BACKUP_CONFIG, null);
  return { ...DEFAULT_BACKUP_CONFIG, ...(saved || {}) };
}

export async function saveBackupConfig(partial) {
  const current = await getBackupConfig();
  const next = { ...current, ...partial };
  await setSetting(KEY_BACKUP_CONFIG, next);
  return next;
}

export async function getSavedDirectoryHandle() {
  return getSetting(KEY_BACKUP_DIR_HANDLE, null);
}

export async function pickBackupDirectory() {
  if (!supportsFileSystemAccess()) {
    throw new Error('Browser ini belum mendukung File System Access API. Aplikasi akan menggunakan unduhan otomatis (Blob Download).');
  }
  const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  await setSetting(KEY_BACKUP_DIR_HANDLE, dirHandle);
  return dirHandle;
}

export async function clearBackupDirectory() {
  await setSetting(KEY_BACKUP_DIR_HANDLE, null);
}

async function verifyDirectoryPermission(dirHandle, requestIfNeeded = false) {
  if (!dirHandle) return false;
  const opts = { mode: 'readwrite' };
  if ((await dirHandle.queryPermission(opts)) === 'granted') return true;
  if (requestIfNeeded && (await dirHandle.requestPermission(opts)) === 'granted') return true;
  return false;
}

export async function buildBackupPayload() {
  const [transactions, categories, wallets, debts] = await Promise.all([
    getAllTransactions(),
    getAllCategories(),
    getAllWallets(),
    getAllDebts()
  ]);
  return {
    app: 'DompetDigitalPWA',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    wallets,
    categories,
    transactions,
    debts
  };
}

function guessCategoryIcon(name, type) {
  const n = String(name || '').toLowerCase();
  if (/makan|minum|kopi|food/.test(n)) return 'utensils';
  if (/bensin|transport|ojek|motor|mobil/.test(n)) return 'car';
  if (/belanja|shop|mart/.test(n)) return 'shoppingBag';
  if (/tagihan|utilitas|listrik|air|internet/.test(n)) return 'receipt';
  if (/sehat|obat|dokter/.test(n)) return 'heart';
  if (/hiburan|film|game/.test(n)) return 'film';
  if (/didik|sekolah|kuliah|buku/.test(n)) return 'book';
  if (/gaji|upah/.test(n)) return 'briefcase';
  if (/usaha|freelance|kerja/.test(n)) return 'laptop';
  if (/invest|saham|reksa/.test(n)) return 'trendingUp';
  if (/hadiah|bonus/.test(n)) return 'gift';
  if (/transfer/.test(n)) return 'swap';
  return type === 'income' ? 'wallet' : 'tag';
}

function normalizeWalletKind(rawKind) {
  const k = String(rawKind || '').toLowerCase();
  if (k.includes('bank')) return { kind: 'Bank', icon: 'landmark' };
  if (k.includes('ewallet') || k.includes('e-wallet') || k.includes('wallet')) return { kind: 'E-Wallet', icon: 'smartphone' };
  return { kind: 'Tunai', icon: 'banknote' };
}

function parseDateAndTime(rawDate, rawTime) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { date: s, time: String(rawTime || '00:00').slice(0, 5) };
  }
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return { date: `${y}-${m}-${d}`, time: rawTime ? String(rawTime).slice(0, 5) : `${hh}:${mm}` };
  }
  return null;
}

export function validateBackupPayload(data) {
  const errors = [];
  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Format JSON tidak valid.'] };
  }
  const supportedApps = ['DompetDigitalPWA', 'catatan-keuangan'];
  if (data.app && !supportedApps.includes(data.app)) {
    errors.push('Berkas bukan cadangan resmi Dompet Digital / Catatan Keuangan.');
  }
  if (!Array.isArray(data.transactions)) {
    errors.push('Data transaksi tidak ditemukan atau bukan array.');
  }
  if (data.categories !== undefined && !Array.isArray(data.categories)) {
    errors.push('Data kategori tidak valid.');
  }
  if (data.debts !== undefined && !Array.isArray(data.debts)) {
    errors.push('Data utang-piutang tidak valid.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const validWallets = Array.isArray(data.wallets)
    ? data.wallets
        .filter((w) => w && w.id && w.name)
        .map((w, idx) => {
          const mapped = normalizeWalletKind(w.kind || w.type);
          return {
            id: String(w.id),
            name: String(w.name).trim(),
            kind: mapped.kind,
            icon: w.icon ? String(w.icon) : mapped.icon,
            color: String(w.color || '#158059'),
            initialBalance: Math.round(Number(w.initialBalance) || 0),
            sortOrder: typeof w.sortOrder === 'number' ? w.sortOrder : idx
          };
        })
    : [];

  const defaultWalletId = validWallets[0]?.id || 'wallet_cash';

  const validCategories = Array.isArray(data.categories)
    ? data.categories
        .filter((c) => c && c.id && c.name)
        .map((c, idx) => {
          const rawType = String(c.type || '').toLowerCase();
          const type = rawType === 'income' || rawType === 'in' ? 'income' : 'expense';
          return {
            id: String(c.id),
            name: String(c.name).trim(),
            type,
            icon: c.icon ? String(c.icon) : guessCategoryIcon(c.name, type),
            color: String(c.color || '#475569'),
            sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx
          };
        })
    : [];

  const validTransactions = [];
  for (let i = 0; i < data.transactions.length; i++) {
    const tx = data.transactions[i];
    if (!tx || typeof tx !== 'object') continue;
    if (!tx.id || !tx.date || typeof tx.amount === 'undefined') continue;

    const parsedDT = parseDateAndTime(tx.date, tx.time);
    if (!parsedDT) continue;

    const rawType = String(tx.type || '').toLowerCase();
    const isTransfer = rawType === 'transfer' || tx.catId === 'c-transfer' || Boolean(tx.toWalletId);
    const type = isTransfer ? 'transfer' : (rawType === 'income' || rawType === 'in' ? 'income' : 'expense');

    const rawCatId = tx.categoryId || tx.catId;
    const rawWalletId = tx.walletId || tx.fromWalletId || defaultWalletId;

    validTransactions.push({
      id: String(tx.id),
      type,
      amount: Math.max(0, Math.round(Number(tx.amount) || 0)),
      categoryId: isTransfer ? 'transfer' : String(rawCatId || (type === 'income' ? 'cat_inc_other' : 'cat_exp_other')),
      walletId: String(rawWalletId),
      toWalletId: isTransfer && tx.toWalletId ? String(tx.toWalletId) : null,
      date: parsedDT.date,
      time: parsedDT.time,
      note: String(tx.note || ''),
      createdAt: Number(tx.createdAt) || new Date(tx.date).getTime() || Date.now()
    });
  }

  const validDebts = [];
  if (Array.isArray(data.debts)) {
    for (const debt of data.debts) {
      if (!debt || typeof debt !== 'object') continue;
      if (!debt.id || !debt.person) continue;
      const amount = Math.max(0, Math.round(Number(debt.amount) || 0));
      if (amount <= 0) continue;
      const parsedDate = parseDateAndTime(debt.date);
      const parsedDue = debt.dueDate ? parseDateAndTime(debt.dueDate) : null;
      const payments = Array.isArray(debt.payments)
        ? debt.payments
            .filter((p) => p && typeof p === 'object')
            .map((p, idx) => {
              const parsedPayDate = parseDateAndTime(p.date);
              return {
                id: String(p.id || `dp_${debt.id}_${idx}`),
                amount: Math.max(0, Math.round(Number(p.amount) || 0)),
                date: parsedPayDate ? parsedPayDate.date : (parsedDate ? parsedDate.date : toLocalDateInput()),
                walletId: p.walletId ? String(p.walletId) : null,
                txId: p.txId ? String(p.txId) : null,
                note: String(p.note || '').trim(),
                recordTransaction: p.recordTransaction !== false,
                createdAt: Number(p.createdAt) || Date.now()
              };
            })
            .filter((p) => p.amount > 0)
        : [];
      const isInstallment = debt.paymentMode === 'installment' && Number(debt.installmentCount) >= 2;
      const parsedInstStart = isInstallment && debt.installmentStartDate
        ? parseDateAndTime(debt.installmentStartDate)
        : null;
      validDebts.push({
        id: String(debt.id),
        direction: debt.direction === 'payable' ? 'payable' : 'receivable',
        person: String(debt.person).trim(),
        amount,
        note: String(debt.note || ''),
        walletId: debt.walletId ? String(debt.walletId) : null,
        date: parsedDate ? parsedDate.date : toLocalDateInput(),
        dueDate: parsedDue ? parsedDue.date : null,
        paymentMode: isInstallment ? 'installment' : 'single',
        installmentCount: isInstallment ? Math.min(120, Math.max(2, Math.round(Number(debt.installmentCount)))) : null,
        installmentInterval: isInstallment
          ? (['weekly', 'biweekly', 'monthly'].includes(debt.installmentInterval) ? debt.installmentInterval : 'monthly')
          : null,
        installmentStartDate: isInstallment
          ? (parsedInstStart ? parsedInstStart.date : (parsedDue ? parsedDue.date : (parsedDate ? parsedDate.date : toLocalDateInput())))
          : null,
        payments,
        createdAt: Number(debt.createdAt) || Date.now()
      });
    }
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      transactions: validTransactions,
      categories: validCategories,
      wallets: validWallets,
      debts: validDebts
    }
  };
}

export function triggerBlobDownload(content, filename, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function writeToLocalDirectory(dirHandle, filename, content, requestPerm = false) {
  const allowed = await verifyDirectoryPermission(dirHandle, requestPerm);
  if (!allowed) return false;
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
  return true;
}

/* ==================== Auto Restore Points (IndexedDB) ==================== */

export async function createAutoRestoreSnapshot(reason = 'Otomatis') {
  const payload = await buildBackupPayload();
  const snapshots = (await getSetting(KEY_RESTORE_SNAPSHOTS, [])) || [];

  const entry = {
    id: `snap_${Date.now()}`,
    createdAt: new Date().toISOString(),
    reason,
    txCount: payload.transactions.length,
    debtCount: payload.debts.length,
    payload
  };

  const updated = [entry, ...snapshots].slice(0, MAX_RESTORE_SNAPSHOTS);
  await setSetting(KEY_RESTORE_SNAPSHOTS, updated);
  return entry;
}

export async function getRestoreSnapshots() {
  return (await getSetting(KEY_RESTORE_SNAPSHOTS, [])) || [];
}

export async function restoreFromSnapshot(snapshotId) {
  const snapshots = await getRestoreSnapshots();
  const target = snapshots.find((s) => s.id === snapshotId);
  if (!target || !target.payload) {
    throw new Error('Snapshot pemulihan tidak ditemukan.');
  }
  const validation = validateBackupPayload(target.payload);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }
  await replaceAllData(validation.normalized);
  return validation.normalized;
}

/* ==================== Manual Export & Import ==================== */

export async function exportManualJSON() {
  const payload = await buildBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const filename = `dompet-digital-backup-${toLocalDateInput()}.json`;

  const dirHandle = await getSavedDirectoryHandle();
  if (dirHandle && supportsFileSystemAccess()) {
    try {
      const wrote = await writeToLocalDirectory(dirHandle, filename, json, true);
      if (wrote) {
        await saveBackupConfig({
          lastBackupAt: Date.now(),
          lastBackupDate: toLocalDateInput(),
          lastBackupMethod: 'folder'
        });
        return { method: 'folder', filename };
      }
    } catch {
      // Fall through to Blob download
    }
  }

  triggerBlobDownload(json, filename, 'application/json');
  await saveBackupConfig({
    lastBackupAt: Date.now(),
    lastBackupDate: toLocalDateInput(),
    lastBackupMethod: 'download'
  });
  return { method: 'download', filename };
}

export async function importBackupFile(file) {
  const rawText = await file.text();
  // Strip optional leading header text (e.g. "Backup Catatan Keuangan 3 Des 2026")
  const firstBrace = rawText.indexOf('{');
  const text = firstBrace >= 0 ? rawText.slice(firstBrace) : rawText;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('File tidak dapat dibaca sebagai JSON yang valid.');
  }

  const validation = validateBackupPayload(parsed);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  // Save a local restore point before overwriting
  await createAutoRestoreSnapshot('Sebelum Impor');
  await replaceAllData(validation.normalized);
  return validation.normalized;
}

export function exportTransactionsCSV(transactions, categoriesMap, label = 'semua', walletsMap = new Map()) {
  const headers = ['Tanggal', 'Waktu', 'Jenis', 'Dompet', 'Kategori', 'Jumlah (IDR)', 'Catatan'];
  const escapeCsv = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = [headers.join(',')];
  for (const tx of transactions) {
    const wFrom = walletsMap.get(tx.walletId)?.name || 'Tunai';
    const wTo = tx.toWalletId ? walletsMap.get(tx.toWalletId)?.name : null;
    const walletCol = tx.type === 'transfer' && wTo ? `${wFrom} -> ${wTo}` : wFrom;
    const typeCol = tx.type === 'income' ? 'Pemasukan' : tx.type === 'transfer' ? 'Transfer' : 'Pengeluaran';
    const catName = tx.type === 'transfer' ? 'Pindah Saldo' : (categoriesMap.get(tx.categoryId)?.name || 'Lainnya');
    rows.push([
      tx.date,
      tx.time || '00:00',
      typeCol,
      walletCol,
      catName,
      tx.amount,
      tx.note || ''
    ].map(escapeCsv).join(','));
  }

  // UTF-8 BOM for clean Microsoft Excel compatibility
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const filename = `dompet-digital-laporan-${label}-${toLocalDateInput()}.csv`;
  triggerBlobDownload(csvContent, filename, 'text/csv;charset=utf-8;');
  return filename;
}

/* ==================== Scheduled Auto-Backup Check ==================== */

function isBackupDue(config) {
  if (!config || config.frequency === 'off') return false;
  const today = toLocalDateInput();
  if (!config.lastBackupAt || !config.lastBackupDate) return true;

  const elapsedMs = Date.now() - config.lastBackupAt;
  const dayMs = 24 * 60 * 60 * 1000;

  if (config.frequency === 'daily') {
    return config.lastBackupDate !== today;
  }
  if (config.frequency === 'weekly') {
    return elapsedMs >= 7 * dayMs;
  }
  if (config.frequency === 'monthly') {
    return config.lastBackupDate.slice(0, 7) !== today.slice(0, 7) || elapsedMs >= 30 * dayMs;
  }
  return false;
}

export async function runAutoBackupIfDue() {
  const config = await getBackupConfig();
  if (!isBackupDue(config)) return { ran: false };

  const [transactions, debts] = await Promise.all([getAllTransactions(), getAllDebts()]);
  if (transactions.length === 0 && debts.length === 0) return { ran: false };

  // Always create secondary Auto Restore Point in IndexedDB
  await createAutoRestoreSnapshot(`Auto (${config.frequency})`);

  const payload = await buildBackupPayload();
  const json = JSON.stringify(payload, null, 2);
  const filename = `dompet-digital-auto-${toLocalDateInput()}.json`;
  let method = 'snapshot';

  const dirHandle = await getSavedDirectoryHandle();
  if (dirHandle && supportsFileSystemAccess()) {
    try {
      const wrote = await writeToLocalDirectory(dirHandle, filename, json, false);
      if (wrote) method = 'folder';
    } catch {
      method = 'snapshot';
    }
  }

  await saveBackupConfig({
    lastBackupAt: Date.now(),
    lastBackupDate: toLocalDateInput(),
    lastBackupMethod: method
  });

  return { ran: true, method, filename };
}
