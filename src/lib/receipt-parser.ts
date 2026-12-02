// Membaca nominal total dan tanggal dari teks hasil OCR struk/nota (saran isian, bukan nilai pasti).

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, peb: 2, mar: 3, maret: 3, march: 3,
  apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agus: 8, agustus: 8, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/** "125.000" / "125,000" / "1.250.000,00" / "Rp125000" → 125000 */
export function parseAmountToken(raw: string): number | null {
  let s = raw.replace(/[^\d.,]/g, "");
  if (!s) return null;
  // buang desimal ",00" / ".00" di akhir (rupiah tidak memakai sen)
  if (/[.,]\d{2}$/.test(s)) s = s.slice(0, -3);
  const digits = s.replace(/[.,]/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const AMOUNT_RE = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,9})/gi;
const TOTAL_KEYS = /(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|jumlah\s*bayar|jumlah\s*total|total|jumlah|tagihan|amount\s*due|netto)/i;
const NOT_TOTAL = /(sub\s*total|subtotal|kembali|change|tunai|cash|diskon|discount|ppn|pajak|tax|qty|item)/i;

export function extractTotal(text: string): number | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const candidates: { value: number; score: number }[] = [];
  lines.forEach((line, idx) => {
    const amounts = [...line.matchAll(AMOUNT_RE)].map((m) => parseAmountToken(m[1])).filter((n): n is number => !!n);
    if (amounts.length === 0) return;
    const value = amounts[amounts.length - 1];
    if (value < 100 || value > 10_000_000_000) return;
    let score = 0;
    if (TOTAL_KEYS.test(line)) score += 10;
    if (/grand\s*total|total\s*bayar|jumlah\s*bayar/i.test(line)) score += 5;
    if (NOT_TOTAL.test(line)) score -= 8;
    if (/rp/i.test(line)) score += 1;
    score += idx / lines.length; // total biasanya di bagian bawah
    candidates.push({ value, score });
  });
  if (candidates.length === 0) return null;
  const best = candidates.sort((a, b) => b.score - a.score || b.value - a.value)[0];
  if (best.score >= 10) return best.value;
  // tanpa kata kunci: ambil nominal terbesar yang wajar
  return Math.max(...candidates.map((c) => c.value));
}

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number): string | null => {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
};

/** Tanggal pertama yang masuk akal: 31/12/2026, 31-12-26, 2026-12-31, 31 Des 2026 */
export function extractDate(text: string): string | null {
  const t = text.toLowerCase();
  let m = t.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) { const r = toIso(+m[1], +m[2], +m[3]); if (r) return r; }
  m = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) { const r = toIso(+m[3], +m[2], +m[1]); if (r) return r; }
  m = t.match(/\b(\d{1,2})\s*[-/ ]?\s*([a-z]{3,9})\.?\s*[-/ ]?\s*(\d{2,4})\b/);
  if (m && MONTHS[m[2]]) { const r = toIso(+m[3], MONTHS[m[2]], +m[1]); if (r) return r; }
  return null;
}

export interface ReceiptGuess {
  amount: number | null;
  date: string | null;
  /** baris pertama yang berisi huruf — biasanya nama toko */
  merchant: string | null;
}

export function parseReceipt(text: string): ReceiptGuess {
  const merchant = text.split(/\r?\n/).map((l) => l.trim()).find((l) => /[a-z]{3,}/i.test(l) && l.length <= 60) ?? null;
  return { amount: extractTotal(text), date: extractDate(text), merchant };
}
