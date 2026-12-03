/**
 * Application Entry Point
 * Initializes IndexedDB, Theme, UI Controller, Auto-Backup, and PWA Service Worker.
 */

import { initDB } from './db/db.js';
import {
  bindUIEvents,
  initTheme,
  refreshCategories,
  refreshWallets,
  renderDashboardView,
  showToast
} from './modules/ui.js';
import { runAutoBackupIfDue } from './modules/backup.js';

let deferredInstallPrompt = null;

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const doRegister = () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration error in unsupported contexts (e.g. file://)
    });
  };
  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

function setupInstallPrompt() {
  const installBtn = document.getElementById('btn-install-pwa');
  if (!installBtn) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.hidden = false;
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.hidden = true;
    if (outcome === 'accepted') {
      showToast('Aplikasi berhasil diinstal.', 'success');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
}

async function bootstrap() {
  registerServiceWorker();
  setupInstallPrompt();

  try {
    await initDB();
    if (new URLSearchParams(window.location.search).get('restore') === '1') {
      const resp = await fetch('./backup-user-2026-12-03.json', { cache: 'no-store' });
      if (resp.ok) {
        const parsed = await resp.json();
        const check = validateBackupPayload(parsed);
        if (check.valid) {
          await replaceAllData(check.normalized);
          window.history.replaceState({}, '', './index.html');
        }
      }
    }
    bindUIEvents();
    await initTheme();
    await Promise.all([refreshCategories(), refreshWallets()]);
    await renderDashboardView();

    // Run scheduled Auto-Backup check in background
    const backupResult = await runAutoBackupIfDue();
    if (backupResult.ran) {
      const msg =
        backupResult.method === 'folder'
          ? `Backup otomatis tersimpan ke folder (${backupResult.filename}).`
          : 'Auto Restore Point diperbarui di penyimpanan lokal.';
      showToast(msg, 'success');
    }
  } catch (err) {
    console.error('Initialization failed:', err);
    showToast('Gagal memuat database lokal aplikasi.', 'error');
  }
}

bootstrap();
