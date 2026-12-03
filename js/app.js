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
  const sidebarInstallBtn = document.getElementById('btn-install-pwa');
  const statusEl = document.getElementById('pwa-install-status');
  const triggers = document.querySelectorAll('[data-install-trigger]');

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  const updateInstallUI = () => {
    const installed = isStandalone();
    if (installed) {
      if (sidebarInstallBtn) sidebarInstallBtn.hidden = true;
      if (statusEl) statusEl.textContent = 'Aplikasi sudah terinstal dan berjalan dalam mode mandiri (Standalone PWA).';
      triggers.forEach((btn) => {
        btn.disabled = true;
        const label = btn.querySelector('span:last-child');
        if (label) label.textContent = 'Terinstal';
      });
    }
  };

  const handleInstallClick = async () => {
    if (isStandalone()) {
      showToast('Aplikasi sudah terinstal di perangkat ini.', 'success');
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (sidebarInstallBtn) sidebarInstallBtn.hidden = true;
      if (outcome === 'accepted') {
        showToast('Aplikasi berhasil diinstal.', 'success');
      }
      return;
    }

    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua);
    if (isIOS) {
      showToast('Di Safari iOS: ketuk tombol Bagikan (Share), lalu pilih "Tambah ke Layar Utama".');
    } else {
      showToast('Ketuk menu browser (⋮) lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama".');
    }
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (sidebarInstallBtn) sidebarInstallBtn.hidden = false;
  });

  if (sidebarInstallBtn) {
    sidebarInstallBtn.addEventListener('click', handleInstallClick);
  }
  triggers.forEach((btn) => btn.addEventListener('click', handleInstallClick));

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (sidebarInstallBtn) sidebarInstallBtn.hidden = true;
    if (statusEl) statusEl.textContent = 'Aplikasi sudah terinstal di perangkat Anda.';
    showToast('Aplikasi berhasil diinstal.', 'success');
  });

  updateInstallUI();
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
