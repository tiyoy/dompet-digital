/**
 * Client-Side Receipt OCR Scanner & Indonesian Receipt Parser
 * Lazy-loads Tesseract.js v5 on demand (0 KB initial bundle impact)
 * with HTML5 Canvas grayscale/contrast preprocessing for thermal receipts.
 */

import { toLocalDateInput } from '../utils/constants.js';

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
let tesseractLoadPromise = null;

function loadTesseract() {
  if (typeof window !== 'undefined' && window.Tesseract) {
    return Promise.resolve(window.Tesseract);
  }
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else reject(new Error('Mesin OCR gagal diinisialisasi.'));
    };
    script.onerror = () => {
      tesseractLoadPromise = null;
      reject(new Error('Gagal memuat mesin OCR. Pastikan koneksi internet aktif saat pertama kali memindai struk.'));
    };
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

/**
 * Preprocess receipt image on HTML5 Canvas: resize, grayscale & contrast boost
 */
export function preprocessReceiptImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1400;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // Grayscale + moderate contrast stretch for thermal receipts
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const contrast = 1.35;
        const intercept = 128 * (1 - contrast);
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const adj = Math.max(0, Math.min(255, gray * contrast + intercept));
          d[i] = adj;
          d[i + 1] = adj;
          d[i + 2] = adj;
        }
        ctx.putImageData(imgData, 0, 0);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Berkas gambar tidak dapat dibaca.'));
    };
    img.src = url;
  });
}

/**
 * Extract integer Rupiah values from a line of text
 */
function extractAmountsFromLine(line) {
  // Match formatted thousands (e.g. 45.000, 1.250.000, 45,000) or plain 4-8 digit numbers
  const matches = line.match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|(?:rp\.?\s*)\d{3,8}/gi);
  if (!matches) return [];

  const values = [];
  for (const raw of matches) {
    let cleaned = raw.replace(/rp\.?\s*/gi, '').trim();
    // Strip trailing cents like ,00 or .00
    cleaned = cleaned.replace(/[.,]00$/, '');
    const digits = cleaned.replace(/[^\d]/g, '');
    const num = parseInt(digits, 10);
    if (num >= 100 && num <= 500_000_000) {
      values.push(num);
    }
  }
  return values;
}

/**
 * Parse raw OCR text into structured transaction fields
 */
export function parseReceiptText(rawText, categories = []) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  // 1. Detect Total Amount
  const priorityKeywords = [
    'grand total',
    'total bayar',
    'total belanja',
    'total tagihan',
    'total harga',
    'total pembayaran',
    'jumlah bayar',
    'total'
  ];
  const secondaryKeywords = ['subtotal', 'sub total', 'tagihan', 'bayar', 'qris', 'debit', 'tunai', 'cash'];
  const ignoreKeywords = ['kembali', 'kembalian', 'change', 'hemat', 'diskon', 'discount', 'poin', 'npwp', 'telp', 'wa'];

  let detectedAmount = 0;

  for (const kw of priorityKeywords) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const lower = lines[i].toLowerCase();
      if (ignoreKeywords.some((ig) => lower.includes(ig))) continue;
      if (lower.includes(kw)) {
        const nums = extractAmountsFromLine(lines[i]);
        if (nums.length > 0) {
          detectedAmount = Math.max(...nums);
          break;
        }
        // Check next line if total value wrapped below label
        if (i + 1 < lines.length) {
          const nextNums = extractAmountsFromLine(lines[i + 1]);
          if (nextNums.length > 0) {
            detectedAmount = Math.max(...nextNums);
            break;
          }
        }
      }
    }
    if (detectedAmount > 0) break;
  }

  if (detectedAmount === 0) {
    for (const kw of secondaryKeywords) {
      for (let i = lines.length - 1; i >= 0; i--) {
        const lower = lines[i].toLowerCase();
        if (ignoreKeywords.some((ig) => lower.includes(ig))) continue;
        if (lower.includes(kw)) {
          const nums = extractAmountsFromLine(lines[i]);
          if (nums.length > 0) {
            detectedAmount = Math.max(...nums);
            break;
          }
        }
      }
      if (detectedAmount > 0) break;
    }
  }

  // Fallback: largest plausible Rupiah number found across lines
  if (detectedAmount === 0) {
    const allNums = [];
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (ignoreKeywords.some((ig) => lower.includes(ig))) continue;
      allNums.push(...extractAmountsFromLine(line));
    }
    if (allNums.length > 0) {
      detectedAmount = Math.max(...allNums);
    }
  }

  // 2. Detect Merchant / Note from top lines
  let merchant = '';
  for (const line of lines.slice(0, 5)) {
    const cleaned = line.replace(/[^a-zA-Z0-9\s&.'-]/g, '').trim();
    if (cleaned.length >= 3 && !/^\d+$/.test(cleaned) && !/^jl\.?\s/i.test(cleaned)) {
      merchant = cleaned.slice(0, 60);
      break;
    }
  }

  // 3. Detect Date (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD)
  let detectedDate = toLocalDateInput(new Date());
  const fullText = lines.join(' ');
  const isoMatch = fullText.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  const dmyMatch = fullText.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2}|\d{2})\b/);

  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    detectedDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  } else if (dmyMatch) {
    let [, d, m, y] = dmyMatch;
    if (y.length === 2) y = `20${y}`;
    detectedDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // 4. Suggest Expense Category from keywords
  const lowerAll = fullText.toLowerCase();
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const findCat = (patterns) =>
    expenseCats.find((c) => patterns.some((p) => c.name.toLowerCase().includes(p)))?.id || null;

  let suggestedCategoryId = null;
  if (/kopi|coffee|cafe|starbucks|kenangan|fore|resto|warung|makan|bakso|mie|ayam|nasi|kfc|mcd|pizza|bakery|roti|minum/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['makan', 'kopi', 'food']);
  } else if (/pertamina|spbu|shell|bensin|pertalite|pertamax|solar|parkir|tol|grab|gojek|ojek|tiket|kereta/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['transport', 'bensin']);
  } else if (/indomaret|alfamart|alfamidi|superindo|hypermart|transmart|mart|swalayan|toko|mall|shop|belanja/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['belanja', 'shop']);
  } else if (/pln|listrik|pdam|telkom|indihome|wifi|pulsa|paket data|token|tagihan|internet/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['tagihan', 'utilitas', 'listrik']);
  } else if (/apotek|apotik|kimia farma|k24|klinik|rumah sakit|dokter|obat|farma/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['kesehatan', 'obat']);
  } else if (/bioskop|cinema|xxi|cgv|netflix|spotify|game|hiburan/i.test(lowerAll)) {
    suggestedCategoryId = findCat(['hiburan']);
  }

  return {
    amount: detectedAmount,
    note: merchant,
    date: detectedDate,
    categoryId: suggestedCategoryId || expenseCats[0]?.id || '',
    rawText: lines.join('\n')
  };
}

/**
 * Run OCR on a receipt File (from camera or gallery upload)
 */
export async function scanReceiptFile(file, categories = [], onProgress = () => {}) {
  onProgress(10, 'Memproses gambar struk...');
  const processedDataUrl = await preprocessReceiptImage(file);

  onProgress(20, 'Memuat mesin OCR...');
  const Tesseract = await loadTesseract();

  const result = await Tesseract.recognize(processedDataUrl, 'ind+eng', {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        const pct = Math.min(98, 25 + Math.round(m.progress * 73));
        onProgress(pct, `Membaca teks struk (${pct}%)...`);
      } else if (m.status === 'loading language traineddata') {
        onProgress(24, 'Mengunduh data bahasa OCR...');
      }
    }
  });

  onProgress(100, 'Selesai membaca struk!');
  const text = result?.data?.text || '';
  return parseReceiptText(text, categories);
}
