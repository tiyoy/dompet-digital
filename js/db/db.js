/**
 * IndexedDB Storage Manager Module (v2 with Wallets & Transfers)
 * Handles transactions, categories, wallets, and settings/restore snapshots locally.
 */

import {
  DB_NAME,
  DB_VERSION,
  DEFAULT_CATEGORIES,
  DEFAULT_WALLETS,
  DEFAULT_WALLET_ID,
  toLocalDateInput
} from '../utils/constants.js';

let dbInstance = null;
let transactionsCache = null;

function sortTransactions(items) {
  items.sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt);
  return items;
}

function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function waitTransaction(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

const REQUIRED_STORES = ['transactions', 'categories', 'wallets', 'settings', 'debts'];

function ensureDatabaseStores(db, transaction = null) {
  if (!db.objectStoreNames.contains('transactions')) {
    const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
    txStore.createIndex('date', 'date', { unique: false });
    txStore.createIndex('month', 'month', { unique: false });
    txStore.createIndex('year', 'year', { unique: false });
    txStore.createIndex('type', 'type', { unique: false });
    txStore.createIndex('categoryId', 'categoryId', { unique: false });
    txStore.createIndex('walletId', 'walletId', { unique: false });
    txStore.createIndex('timestamp', 'timestamp', { unique: false });
  } else if (transaction) {
    const txStore = transaction.objectStore('transactions');
    if (!txStore.indexNames.contains('walletId')) {
      txStore.createIndex('walletId', 'walletId', { unique: false });
    }
  }

  if (!db.objectStoreNames.contains('categories')) {
    const catStore = db.createObjectStore('categories', { keyPath: 'id' });
    catStore.createIndex('type', 'type', { unique: false });
  }

  if (!db.objectStoreNames.contains('wallets')) {
    db.createObjectStore('wallets', { keyPath: 'id' });
  }

  if (!db.objectStoreNames.contains('settings')) {
    db.createObjectStore('settings', { keyPath: 'key' });
  }

  if (!db.objectStoreNames.contains('debts')) {
    const debtStore = db.createObjectStore('debts', { keyPath: 'id' });
    debtStore.createIndex('direction', 'direction', { unique: false });
    debtStore.createIndex('dueDate', 'dueDate', { unique: false });
  }
}

function openDatabase(version) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, version);

    request.onupgradeneeded = (event) => {
      ensureDatabaseStores(event.target.result, event.target.transaction);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function initDB() {
  if (dbInstance) return dbInstance;

  let db = await openDatabase(DB_VERSION);
  const missingStores = REQUIRED_STORES.filter((name) => !db.objectStoreNames.contains(name));
  if (missingStores.length > 0) {
    const nextVersion = Math.max(DB_VERSION, db.version + 1);
    db.close();
    db = await openDatabase(nextVersion);
  }

  dbInstance = db;
  await seedDefaultsIfEmpty();
  return dbInstance;
}

async function seedDefaultsIfEmpty() {
  const [cats, wallets] = await Promise.all([getAllCategories(), getAllWallets()]);

  if (cats.length === 0) {
    const tx = dbInstance.transaction('categories', 'readwrite');
    const store = tx.objectStore('categories');
    for (const cat of DEFAULT_CATEGORIES) store.put(cat);
    await waitTransaction(tx);
  }

  if (wallets.length === 0) {
    const tx = dbInstance.transaction('wallets', 'readwrite');
    const store = tx.objectStore('wallets');
    for (const w of DEFAULT_WALLETS) store.put(w);
    await waitTransaction(tx);
  }
}

function normalizeTransaction(raw) {
  const date = raw.date;
  const time = raw.time || '00:00';
  const month = date.slice(0, 7);
  const year = date.slice(0, 4);
  const timestamp = new Date(`${date}T${time}:00`).getTime() || Date.now();
  const type = raw.type === 'income' || raw.type === 'transfer' ? raw.type : 'expense';

  return {
    id: raw.id,
    type,
    amount: Math.max(0, Math.round(Number(raw.amount) || 0)),
    categoryId: type === 'transfer' ? 'transfer' : raw.categoryId,
    walletId: raw.walletId || DEFAULT_WALLET_ID,
    toWalletId: type === 'transfer' ? (raw.toWalletId || null) : null,
    date,
    time,
    month,
    year,
    note: String(raw.note || '').trim(),
    timestamp,
    createdAt: raw.createdAt || Date.now(),
    updatedAt: Date.now()
  };
}

/* ==================== Transactions CRUD ==================== */

export async function addTransaction(rawTx) {
  const db = await initDB();
  const record = normalizeTransaction(rawTx);
  const tx = db.transaction('transactions', 'readwrite');
  tx.objectStore('transactions').add(record);
  await waitTransaction(tx);
  if (transactionsCache) {
    transactionsCache.push(record);
    sortTransactions(transactionsCache);
  }
  return record;
}

export async function updateTransaction(rawTx) {
  const db = await initDB();
  const record = normalizeTransaction(rawTx);
  const tx = db.transaction('transactions', 'readwrite');
  tx.objectStore('transactions').put(record);
  await waitTransaction(tx);
  if (transactionsCache) {
    const idx = transactionsCache.findIndex((item) => item.id === record.id);
    if (idx >= 0) transactionsCache[idx] = record;
    else transactionsCache.push(record);
    sortTransactions(transactionsCache);
  }
  return record;
}

export async function deleteTransaction(id) {
  const db = await initDB();
  const tx = db.transaction('transactions', 'readwrite');
  tx.objectStore('transactions').delete(id);
  await waitTransaction(tx);
  if (transactionsCache) {
    const idx = transactionsCache.findIndex((item) => item.id === id);
    if (idx >= 0) transactionsCache.splice(idx, 1);
  }
}

export async function getTransaction(id) {
  const db = await initDB();
  const tx = db.transaction('transactions', 'readonly');
  return promisifyRequest(tx.objectStore('transactions').get(id));
}

async function loadTransactions() {
  if (transactionsCache) return transactionsCache;
  const db = await initDB();
  const tx = db.transaction('transactions', 'readonly');
  const items = await promisifyRequest(tx.objectStore('transactions').getAll());
  sortTransactions(items);
  transactionsCache = items;
  return items;
}

export async function getAllTransactions() {
  const items = await loadTransactions();
  return items.slice();
}

export async function getTransactionsByMonth(monthStr) {
  const items = await loadTransactions();
  return items.filter((item) => item.month === monthStr);
}

export async function getTransactionsByYear(yearStr) {
  const year = String(yearStr);
  const items = await loadTransactions();
  return items.filter((item) => item.year === year);
}

/* ==================== Wallets CRUD ==================== */

export async function getAllWallets() {
  const db = await initDB();
  const tx = db.transaction('wallets', 'readonly');
  const items = await promisifyRequest(tx.objectStore('wallets').getAll());
  const defaultOrder = { wallet_cash: 0, wallet_bank: 1, wallet_ewallet: 2 };
  items.sort((a, b) => {
    const oa = typeof a.sortOrder === 'number' ? a.sortOrder : (defaultOrder[a.id] ?? 99);
    const ob = typeof b.sortOrder === 'number' ? b.sortOrder : (defaultOrder[b.id] ?? 99);
    return oa - ob;
  });
  return items;
}

export async function saveWallet(wallet) {
  const db = await initDB();
  const record = {
    id: wallet.id,
    name: String(wallet.name || '').trim(),
    kind: wallet.kind || 'Tunai',
    icon: wallet.icon || 'wallet',
    color: wallet.color || '#158059',
    initialBalance: Math.round(Number(wallet.initialBalance) || 0),
    sortOrder: typeof wallet.sortOrder === 'number' ? wallet.sortOrder : 99
  };
  const tx = db.transaction('wallets', 'readwrite');
  tx.objectStore('wallets').put(record);
  await waitTransaction(tx);
  return record;
}

export async function deleteWallet(id) {
  const db = await initDB();
  const tx = db.transaction('wallets', 'readwrite');
  tx.objectStore('wallets').delete(id);
  await waitTransaction(tx);
}

/* ==================== Categories CRUD ==================== */

export async function getAllCategories() {
  const db = await initDB();
  const tx = db.transaction('categories', 'readonly');
  const items = await promisifyRequest(tx.objectStore('categories').getAll());
  items.sort((a, b) => {
    const oa = typeof a.sortOrder === 'number' ? a.sortOrder : 999;
    const ob = typeof b.sortOrder === 'number' ? b.sortOrder : 999;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name);
  });
  return items;
}

export async function saveCategory(category) {
  const db = await initDB();
  const tx = db.transaction('categories', 'readwrite');
  tx.objectStore('categories').put(category);
  await waitTransaction(tx);
  return category;
}

export async function deleteCategory(id) {
  const db = await initDB();
  const tx = db.transaction('categories', 'readwrite');
  tx.objectStore('categories').delete(id);
  await waitTransaction(tx);
}

/* ==================== Debts (Hutang & Piutang) CRUD ==================== */

function normalizeDebt(raw) {
  const direction = raw.direction === 'payable' ? 'payable' : 'receivable';
  const today = toLocalDateInput();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : today;
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.dueDate || '')) ? String(raw.dueDate) : null;
  const now = Date.now();

  const payments = Array.isArray(raw.payments)
    ? raw.payments
        .filter((p) => p && typeof p === 'object')
        .map((p, idx) => {
          const pDate = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : date;
          return {
            id: p.id || `dp_${now}_${idx}`,
            amount: Math.max(0, Math.round(Number(p.amount) || 0)),
            date: pDate,
            walletId: p.walletId || null,
            txId: p.txId || null,
            note: String(p.note || '').trim(),
            recordTransaction: p.recordTransaction !== false,
            createdAt: Number(p.createdAt) || now
          };
        })
        .filter((p) => p.amount > 0)
    : [];

  const isInstallment = raw.paymentMode === 'installment' && Number(raw.installmentCount) >= 2;
  const installmentCount = isInstallment
    ? Math.min(120, Math.max(2, Math.round(Number(raw.installmentCount))))
    : null;
  const installmentInterval = isInstallment
    ? (['weekly', 'biweekly', 'monthly'].includes(raw.installmentInterval) ? raw.installmentInterval : 'monthly')
    : null;
  const rawStart = String(raw.installmentStartDate || '');
  const installmentStartDate = isInstallment
    ? (/^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : (dueDate || date))
    : null;

  return {
    id: raw.id,
    direction,
    person: String(raw.person || '').trim(),
    amount: Math.max(0, Math.round(Number(raw.amount) || 0)),
    note: String(raw.note || '').trim(),
    walletId: raw.walletId || null,
    date,
    dueDate: isInstallment ? installmentStartDate : dueDate,
    paymentMode: isInstallment ? 'installment' : 'single',
    installmentCount,
    installmentInterval,
    installmentStartDate,
    payments,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: now
  };
}

export async function addDebt(rawDebt) {
  const db = await initDB();
  const record = normalizeDebt(rawDebt);
  const tx = db.transaction('debts', 'readwrite');
  tx.objectStore('debts').add(record);
  await waitTransaction(tx);
  return record;
}

export async function saveDebt(rawDebt) {
  const db = await initDB();
  const record = normalizeDebt(rawDebt);
  const tx = db.transaction('debts', 'readwrite');
  tx.objectStore('debts').put(record);
  await waitTransaction(tx);
  return record;
}

export async function deleteDebt(id) {
  const db = await initDB();
  const tx = db.transaction('debts', 'readwrite');
  tx.objectStore('debts').delete(id);
  await waitTransaction(tx);
}

export async function getDebt(id) {
  const db = await initDB();
  const tx = db.transaction('debts', 'readonly');
  return promisifyRequest(tx.objectStore('debts').get(id));
}

export async function getAllDebts() {
  const db = await initDB();
  const tx = db.transaction('debts', 'readonly');
  const items = await promisifyRequest(tx.objectStore('debts').getAll());
  items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return items;
}

/* ==================== Settings Store ==================== */

export async function getSetting(key, defaultValue = null) {
  const db = await initDB();
  const tx = db.transaction('settings', 'readonly');
  const res = await promisifyRequest(tx.objectStore('settings').get(key));
  return res ? res.value : defaultValue;
}

export async function setSetting(key, value) {
  const db = await initDB();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key, value });
  await waitTransaction(tx);
}

/* ==================== Bulk Import / Reset ==================== */

export async function replaceAllData({ transactions = [], categories = [], wallets = [], debts = [] }) {
  const db = await initDB();
  const tx = db.transaction(['transactions', 'categories', 'wallets', 'debts'], 'readwrite');
  const txStore = tx.objectStore('transactions');
  const catStore = tx.objectStore('categories');
  const walletStore = tx.objectStore('wallets');
  const debtStore = tx.objectStore('debts');

  txStore.clear();
  catStore.clear();
  walletStore.clear();
  debtStore.clear();

  const finalCategories = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  for (const cat of finalCategories) catStore.put(cat);

  const finalWallets = wallets.length > 0 ? wallets : DEFAULT_WALLETS;
  for (const w of finalWallets) walletStore.put(w);

  for (const item of transactions) txStore.put(normalizeTransaction(item));
  for (const item of debts) {
    if (item && item.id && item.person) debtStore.put(normalizeDebt(item));
  }
  await waitTransaction(tx);
  transactionsCache = null;
}

export async function clearAllData() {
  const db = await initDB();
  const tx = db.transaction(['transactions', 'categories', 'wallets', 'settings', 'debts'], 'readwrite');
  tx.objectStore('transactions').clear();
  tx.objectStore('categories').clear();
  tx.objectStore('wallets').clear();
  tx.objectStore('settings').clear();
  tx.objectStore('debts').clear();
  await waitTransaction(tx);
  transactionsCache = null;
  await seedDefaultsIfEmpty();
}
