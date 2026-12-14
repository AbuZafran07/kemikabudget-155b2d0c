import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { escapeHtml } from './htmlEscape';

export interface TopupLetterItem {
  category: string;
  allocated: number;
  used: number;
  pending: number;
  amount: number;
  notes?: string | null;
}
export interface TopupLetterForecast { month_start: string; amount: number; notes?: string | null }
export interface TopupLetterData {
  topup_number: string;
  created_at: string;
  title: string;
  reason: string;
  reference_number?: string | null;
  division_name: string;
  division_code: string;
  period_name: string;
  requester_name: string;
  items: TopupLetterItem[];
  forecasts: TopupLetterForecast[];
  forecast_files: string[];
}

const num = (n: number) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0 }).format(Math.round(Number(n) || 0));

export const terbilang = (value: number): string => {
  const n = Math.floor(Math.abs(value));
  const s = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  const f = (x: number): string => {
    if (x < 12) return s[x];
    if (x < 20) return f(x - 10) + ' Belas';
    if (x < 100) return f(Math.floor(x / 10)) + ' Puluh' + (x % 10 ? ' ' + f(x % 10) : '');
    if (x < 200) return 'Seratus' + (x % 100 ? ' ' + f(x % 100) : '');
    if (x < 1000) return f(Math.floor(x / 100)) + ' Ratus' + (x % 100 ? ' ' + f(x % 100) : '');
    if (x < 2000) return 'Seribu' + (x % 1000 ? ' ' + f(x % 1000) : '');
    if (x < 1e6) return f(Math.floor(x / 1000)) + ' Ribu' + (x % 1000 ? ' ' + f(x % 1000) : '');
    if (x < 1e9) return f(Math.floor(x / 1e6)) + ' Juta' + (x % 1e6 ? ' ' + f(x % 1e6) : '');
    if (x < 1e12) return f(Math.floor(x / 1e9)) + ' Miliar' + (x % 1e9 ? ' ' + f(x % 1e9) : '');
    return f(Math.floor(x / 1e12)) + ' Triliun' + (x % 1e12 ? ' ' + f(x % 1e12) : '');
  };
  return n === 0 ? 'Nol Rupiah' : `${f(n)} Rupiah`;
};

export const generateTopupLetterHTML = (d: TopupLetterData, logoBase64?: string): string => {
  const e = (v: unknown) => escapeHtml(v == null ? '' : String(v));
  const total = d.items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const letterDate = format(new Date(d.created_at), 'dd MMMM yyyy', { locale: localeId });
  const hasForecast = d.forecasts.length > 0 || d.forecast_files.length > 0;
  const fcTotal = d.forecasts.reduce((s, f) => s + Number(f.amount || 0), 0);
  const logo = logoBase64
    ? `<img src="${logoBase64}" alt="Kemika" style="height:54px" />`
    : `<div style="font-size:22px;font-weight:bold;color:#1a5f2a;font-style:italic">Kemika</div>`;

  const itemRows = d.items.map((i, idx) => {
    const sisa = i.allocated - i.used - i.pending;
    return `<tr>
      <td class="c">${idx + 1}</td>
      <td>${e(i.category)}${i.notes ? `<div class="muted">${e(i.notes)}</div>` : ''}</td>
      <td class="r">${num(i.allocated)}</td>
      <td class="r">${num(i.used)}</td>
      <td class="r">${num(i.pending)}</td>
      <td class="r ${sisa < 0 ? 'neg' : ''}">${num(sisa)}</td>
      <td class="r b">${num(i.amount)}</td>
      <td class="r">${num(i.allocated + i.amount)}</td>
    </tr>`;
  }).join('');

  const fcRows = d.forecasts.map((f, idx) => `<tr>
      <td class="c">${idx + 1}</td>
      <td>${e(format(new Date(f.month_start + 'T00:00:00'), 'MMMM yyyy', { locale: localeId }))}</td>
      <td class="r">${num(f.amount)}</td>
      <td>${e(f.notes || '')}</td>
    </tr>`).join('');

  const header = `
    <div class="kop">
      <div>${logo}</div>
      <div class="kop-text"><div class="co">PT KEMIKA KARYA PRATAMA</div><div class="muted">Kemika Spreading Solutions</div></div>
    </div>`;

  const sign = (role: string, title: string, name = '') => `
    <td class="sig"><div class="sig-role">${role}</div><div class="sig-space"></div>
      <div class="sig-name">${name ? e(name) : '&nbsp;'}</div><div class="sig-title">${title}</div></td>`;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<title>Surat Permohonan Top Up ${e(d.topup_number)}</title>
<style>
  @page { size: A4; margin: 18mm 18mm 16mm 18mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.45; color: #000; background: #fff; }
  html, body { width: 100%; }
  .page { width: 100%; padding: 0 1.5mm; overflow: hidden; }
  .no-print { display: block; }
  .page + .page { page-break-before: always; }
  .kop { display: flex; align-items: center; gap: 14px; border-bottom: 2.5px solid #1a5f2a; padding-bottom: 8px; margin-bottom: 16px; }
  .co { font-size: 14pt; font-weight: bold; color: #1a5f2a; }
  .muted { color: #555; font-size: 9pt; }
  .meta td { padding: 1px 6px 1px 0; vertical-align: top; }
  p { margin: 8px 0; text-align: justify; }
  table.grid { width: 100%; table-layout: fixed; border-collapse: collapse; margin: 10px 0; font-size: 9pt; }
  table.grid th, table.grid td { border: 1px solid #444; padding: 4px 5px; vertical-align: top; }
  table.grid th { background: #e8f1ea; text-align: center; }
  .r { text-align: right; } .c { text-align: center; } .b { font-weight: bold; } .neg { color: #b00020; }
  .reason { border: 1px solid #ccc; padding: 6px 8px; white-space: pre-wrap; background: #fafafa; font-size: 10pt; }
  table.sign { width: 100%; border-collapse: collapse; margin-top: 18px; page-break-inside: avoid; }
  .sig { width: 25%; text-align: center; vertical-align: top; border: 1px solid #444; padding: 6px 4px; font-size: 9.5pt; }
  .sig-role { font-weight: bold; } .sig-space { height: 62px; }
  .sig-name { border-top: 1px solid #000; margin: 0 8px; padding-top: 2px; font-weight: bold; min-height: 16px; }
  .sig-title { font-size: 9pt; color: #333; }
  h2 { font-size: 12pt; text-align: center; margin-bottom: 4px; text-decoration: underline; }
  .no-print { position: fixed; top: 10px; right: 10px; }
  .no-print button { padding: 8px 16px; background: #1a5f2a; color: #fff; border: 0; border-radius: 6px; cursor: pointer; font-size: 11pt; }
  @media print { .no-print { display: none; } }
</style></head>
<body>
<div class="no-print"><button onclick="window.print()">Cetak / Simpan PDF</button></div>
<div class="page">
  ${header}
  <table class="meta">
    <tr><td>Nomor</td><td>:</td><td><b>${e(d.topup_number)}</b></td></tr>
    <tr><td>Tanggal</td><td>:</td><td>${e(letterDate)}</td></tr>
    <tr><td>Lampiran</td><td>:</td><td>${hasForecast ? '1 (satu) berkas — Forecast Penggunaan Dana' : '-'}</td></tr>
    <tr><td>Perihal</td><td>:</td><td><b>Permohonan Top Up Anggaran — ${e(d.title)}</b></td></tr>
    ${d.reference_number ? `<tr><td>Referensi</td><td>:</td><td>${e(d.reference_number)}</td></tr>` : ''}
  </table>

  <p style="margin-top:14px">Kepada Yth.<br/><b>Direktur Utama</b><br/>PT Kemika Karya Pratama<br/>di Tempat</p>
  <p>Dengan hormat,</p>
  <p>Bersama surat ini, kami dari Divisi <b>${e(d.division_name)} (${e(d.division_code)})</b> mengajukan permohonan
    penambahan pagu anggaran periode <b>${e(d.period_name)}</b> dengan rincian sebagai berikut:</p>

  <table class="grid">
    <thead><tr>
      <th style="width:5%">No</th><th style="width:22%">Pos Anggaran</th><th style="width:12%">Pagu</th><th style="width:12%">Terpakai</th><th style="width:12%">Dalam Pengajuan</th>
      <th style="width:12%">Sisa Tersedia</th><th style="width:12%">Top Up</th><th style="width:13%">Pagu Baru</th>
    </tr></thead>
    <tbody>${itemRows}
      <tr><td colspan="6" class="r b">TOTAL PERMOHONAN TOP UP</td><td class="r b">${num(total)}</td><td></td></tr>
    </tbody>
  </table>
  <p style="margin-top:0"><i>Terbilang: ${e(terbilang(total))}</i></p>

  <p><b>Alasan dan latar belakang:</b></p>
  <div class="reason">${e(d.reason)}</div>

  <p>Demikian permohonan ini kami sampaikan. Atas perhatian dan persetujuan Bapak/Ibu, kami ucapkan terima kasih.</p>

  <table class="sign"><tr>
    ${sign('Diajukan oleh,', `Pemohon — ${e(d.division_code)}`, d.requester_name)}
    ${sign('Mengetahui,', 'HRGA Manager')}
    ${sign('Mengetahui,', 'FAT Manager')}
    ${sign('Menyetujui,', 'Direktur Utama')}
  </tr></table>
  <p class="muted" style="margin-top:10px">Dokumen ini dicetak dari Aplikasi Budget Kemika. Setelah ditandatangani, unggah kembali ke permohonan ${e(d.topup_number)} sebelum diajukan.</p>
</div>
${hasForecast ? `
<div class="page">
  ${header}
  <h2>LAMPIRAN — FORECAST PENGGUNAAN DANA</h2>
  <p class="c" style="text-align:center;margin-top:0">${e(d.topup_number)} · ${e(d.title)}</p>
  ${d.forecasts.length ? `
  <table class="grid">
    <thead><tr><th style="width:6%">No</th><th style="width:28%">Bulan</th><th style="width:24%">Rencana Penggunaan (Rp)</th><th>Keterangan</th></tr></thead>
    <tbody>${fcRows}
      <tr><td colspan="2" class="r b">TOTAL FORECAST</td><td class="r b">${num(fcTotal)}</td><td></td></tr>
    </tbody>
  </table>
  ${Math.round(fcTotal) !== Math.round(total) ? `<p class="muted">Catatan: total forecast (Rp ${num(fcTotal)}) berbeda dengan total top up (Rp ${num(total)}).</p>` : ''}
  ` : '<p>Rincian forecast terlampir dalam berkas pendukung.</p>'}
  ${d.forecast_files.length ? `<p><b>Berkas forecast pendukung:</b></p><ol style="margin-left:20px">${d.forecast_files.map((f) => `<li>${e(f)}</li>`).join('')}</ol>` : ''}
</div>` : ''}
</body></html>`;
};

export const openTopupLetter = (d: TopupLetterData, logoBase64?: string): boolean => {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(generateTopupLetterHTML(d, logoBase64));
  w.document.close();
  return true;
};
