/**
 * Financial Report Aggregations & Pure HTML5 Canvas Charts
 * Flat Solid Colors (Zero Gradients) with HiDPI support.
 */

import {
  DEFAULT_WALLET_ID,
  MONTH_SHORT_ID,
  formatCompactRupiah,
  formatRupiah
} from '../utils/constants.js';

export function computeSummary(transactions) {
  let income = 0;
  let expense = 0;
  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
  }
  return {
    income,
    expense,
    net: income - expense,
    count: transactions.length
  };
}

export function computeWalletBalances(wallets, transactions) {
  const map = new Map();
  for (const w of wallets) {
    map.set(w.id, {
      ...w,
      balance: Number(w.initialBalance) || 0,
      txCount: 0
    });
  }

  const fallbackId = map.has(DEFAULT_WALLET_ID) ? DEFAULT_WALLET_ID : wallets[0]?.id;
  for (const tx of transactions) {
    const wid = map.has(tx.walletId) ? tx.walletId : fallbackId;
    const fromEntry = map.get(wid);
    if (!fromEntry) continue;

    if (tx.type === 'income') {
      fromEntry.balance += tx.amount;
      fromEntry.txCount += 1;
    } else if (tx.type === 'expense') {
      fromEntry.balance -= tx.amount;
      fromEntry.txCount += 1;
    } else if (tx.type === 'transfer') {
      fromEntry.balance -= tx.amount;
      fromEntry.txCount += 1;
      if (tx.toWalletId && map.has(tx.toWalletId) && tx.toWalletId !== wid) {
        const toEntry = map.get(tx.toWalletId);
        toEntry.balance += tx.amount;
        toEntry.txCount += 1;
      }
    }
  }

  return Array.from(map.values());
}

export function groupByDay(transactions) {
  const map = new Map();
  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    let group = map.get(tx.date);
    if (!group) {
      group = { date: tx.date, income: 0, expense: 0, items: [] };
      map.set(tx.date, group);
    }
    if (tx.type === 'income') group.income += tx.amount;
    else if (tx.type === 'expense') group.expense += tx.amount;
    group.items.push(tx);
  }
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function buildMonthlyTrend(transactions, year, monthIndex, mode = 'weekly') {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  if (mode === 'daily') {
    const labels = [];
    const income = new Array(daysInMonth).fill(0);
    const expense = new Array(daysInMonth).fill(0);
    for (let d = 1; d <= daysInMonth; d++) {
      labels.push(d % 5 === 1 || d === daysInMonth ? String(d) : '');
    }
    for (const tx of transactions) {
      const day = parseInt(tx.date.slice(8, 10), 10);
      if (day >= 1 && day <= daysInMonth) {
        if (tx.type === 'income') income[day - 1] += tx.amount;
        else if (tx.type === 'expense') expense[day - 1] += tx.amount;
      }
    }
    return { labels, income, expense };
  }

  // Weekly buckets (Minggu 1..5)
  const bucketCount = Math.ceil(daysInMonth / 7);
  const labels = [];
  const income = new Array(bucketCount).fill(0);
  const expense = new Array(bucketCount).fill(0);
  for (let w = 0; w < bucketCount; w++) {
    const start = w * 7 + 1;
    const end = Math.min((w + 1) * 7, daysInMonth);
    labels.push(`M${w + 1} (${start}-${end})`);
  }
  for (const tx of transactions) {
    const day = parseInt(tx.date.slice(8, 10), 10);
    const idx = Math.min(bucketCount - 1, Math.floor((day - 1) / 7));
    if (tx.type === 'income') income[idx] += tx.amount;
    else if (tx.type === 'expense') expense[idx] += tx.amount;
  }
  return { labels, income, expense };
}

export function buildAnnualRecap(transactions, year) {
  const months = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    label: MONTH_SHORT_ID[idx],
    income: 0,
    expense: 0,
    net: 0,
    count: 0
  }));

  const yearStr = String(year);
  for (const tx of transactions) {
    if (tx.year !== yearStr) continue;
    const mIdx = parseInt(tx.month.slice(5, 7), 10) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      if (tx.type === 'income') months[mIdx].income += tx.amount;
      else if (tx.type === 'expense') months[mIdx].expense += tx.amount;
      months[mIdx].count += 1;
    }
  }

  for (const m of months) {
    m.net = m.income - m.expense;
  }
  return months;
}

export function buildCategoryDistribution(transactions, categoriesMap, type = 'expense') {
  const totals = new Map();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    grandTotal += tx.amount;
    totals.set(tx.categoryId, (totals.get(tx.categoryId) || 0) + tx.amount);
  }

  const items = [];
  for (const [categoryId, amount] of totals.entries()) {
    const cat = categoriesMap.get(categoryId) || {
      name: 'Lainnya',
      color: '#64748B',
      icon: 'tag'
    };
    items.push({
      categoryId,
      name: cat.name,
      color: cat.color,
      icon: cat.icon,
      amount,
      pct: grandTotal > 0 ? (amount / grandTotal) * 100 : 0
    });
  }

  items.sort((a, b) => b.amount - a.amount);
  return { items, total: grandTotal };
}

/* ==================== HTML5 Canvas Renderers ==================== */

function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    income: styles.getPropertyValue('--color-income').trim() || '#059669',
    expense: styles.getPropertyValue('--color-expense').trim() || '#E11D48',
    textPrimary: styles.getPropertyValue('--text-primary').trim() || '#0F172A',
    textMuted: styles.getPropertyValue('--text-muted').trim() || '#64748B',
    border: styles.getPropertyValue('--border-color').trim() || '#E2E8F0',
    surface: styles.getPropertyValue('--bg-surface').trim() || '#FFFFFF',
    surfaceAlt: styles.getPropertyValue('--bg-surface-alt').trim() || '#F1F5F9'
  };
}

function setupHiDPICanvas(canvas, cssWidth, cssHeight) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  return ctx;
}

/**
 * Render Grouped Bar Chart (Income vs Expense)
 */
export function renderBarChart(canvas, labels, incomeValues, expenseValues) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(280, Math.round(rect.width || 320));
  const height = Math.round(rect.height || 230);
  const ctx = setupHiDPICanvas(canvas, width, height);
  const colors = getThemeColors();

  const padTop = 18;
  const padRight = 12;
  const padBottom = 34;
  const padLeft = 54;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...incomeValues, ...expenseValues);
  const gridSteps = 4;

  // Draw horizontal gridlines and Y labels
  ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= gridSteps; i++) {
    const ratio = i / gridSteps;
    const y = padTop + chartH - ratio * chartH;
    const val = maxVal * ratio;

    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, Math.round(y) + 0.5);
    ctx.lineTo(width - padRight, Math.round(y) + 0.5);
    ctx.stroke();

    ctx.fillStyle = colors.textMuted;
    ctx.fillText(formatCompactRupiah(val), padLeft - 8, y);
  }

  const count = labels.length;
  if (count === 0) return;

  const groupW = chartW / count;
  const barGap = count > 14 ? 1 : 3;
  const barW = Math.max(2, Math.min(18, (groupW * 0.72 - barGap) / 2));

  // Draw bars & X labels
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let i = 0; i < count; i++) {
    const centerX = padLeft + i * groupW + groupW / 2;
    const incVal = incomeValues[i] || 0;
    const expVal = expenseValues[i] || 0;

    const incH = incVal > 0 ? Math.max(2, (incVal / maxVal) * chartH) : 0;
    const expH = expVal > 0 ? Math.max(2, (expVal / maxVal) * chartH) : 0;

    if (incH > 0) {
      ctx.fillStyle = colors.income;
      ctx.fillRect(
        Math.round(centerX - barW - barGap / 2),
        Math.round(padTop + chartH - incH),
        Math.round(barW),
        Math.round(incH)
      );
    }

    if (expH > 0) {
      ctx.fillStyle = colors.expense;
      ctx.fillRect(
        Math.round(centerX + barGap / 2),
        Math.round(padTop + chartH - expH),
        Math.round(barW),
        Math.round(expH)
      );
    }

    if (labels[i]) {
      ctx.fillStyle = colors.textMuted;
      ctx.fillText(labels[i], centerX, padTop + chartH + 10);
    }
  }
}

/**
 * Render Donut Chart for Category Distribution
 */
export function renderDonutChart(canvas, items, totalAmount, centerSubLabel = 'Total') {
  if (!canvas) return;
  const size = 200;
  const ctx = setupHiDPICanvas(canvas, size, size);
  const colors = getThemeColors();

  const cx = size / 2;
  const cy = size / 2;
  const outerR = 88;
  const innerR = 56;

  if (!items || items.length === 0 || totalAmount <= 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, (outerR + innerR) / 2, 0, Math.PI * 2);
    ctx.strokeStyle = colors.surfaceAlt;
    ctx.lineWidth = outerR - innerR;
    ctx.stroke();

    ctx.fillStyle = colors.textMuted;
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Belum ada data', cx, cy);
    return;
  }

  let startAngle = -Math.PI / 2;
  for (const item of items) {
    const sliceAngle = (item.amount / totalAmount) * Math.PI * 2;
    const endAngle = startAngle + sliceAngle;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();

    // Thin crisp separator between slices
    if (items.length > 1) {
      ctx.strokeStyle = colors.surface;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    startAngle = endAngle;
  }

  // Punch inner donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = colors.surface;
  ctx.fill();

  // Center labels
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = colors.textMuted;
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(centerSubLabel, cx, cy - 10);

  ctx.fillStyle = colors.textPrimary;
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const totalText = totalAmount >= 10_000_000
    ? `Rp ${formatCompactRupiah(totalAmount)}`
    : formatRupiah(totalAmount);
  ctx.fillText(totalText, cx, cy + 10);
}
