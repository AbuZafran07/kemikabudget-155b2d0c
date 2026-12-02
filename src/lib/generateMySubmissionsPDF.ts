import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { TYPE_LABEL, type SubmissionItem } from "@/lib/my-submissions";

const rp = (n: number) => "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(n || 0));
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
}

/** Ringkasan pengajuan pribadi satu bulan (A4 portrait). */
export function buildMySubmissionsPDF(opts: { name: string; division?: string | null; ym: string; items: SubmissionItem[] }): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("PT KEMIKA KARYA PRATAMA", 14, 16);
  doc.setFontSize(11);
  doc.text(`Ringkasan Pengajuan Pribadi — ${monthLabel(opts.ym)}`, 14, 23);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Nama: ${opts.name}${opts.division ? `   ·   Divisi: ${opts.division}` : ""}`, 14, 29);
  doc.text(`Dicetak: ${new Date().toLocaleString("id-ID")}`, pageWidth - 14, 29, { align: "right" });

  autoTable(doc, {
    startY: 34,
    head: [["No", "Tanggal", "Jenis", "Nomor", "Keterangan", "Nominal", "Status"]],
    body: opts.items.map((i, idx) => [
      String(idx + 1),
      new Date(i.createdAt).toLocaleDateString("id-ID"),
      TYPE_LABEL[i.type],
      i.number,
      i.title,
      rp(i.amount),
      i.statusLabel,
    ]),
    styles: { fontSize: 8, cellPadding: 1.5, valign: "top" },
    headStyles: { fillColor: [45, 90, 39] },
    columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 20 }, 2: { cellWidth: 24 }, 3: { cellWidth: 30 }, 5: { halign: "right", cellWidth: 26 }, 6: { cellWidth: 32 } },
  });

  const sum = (pred: (i: SubmissionItem) => boolean) => opts.items.filter(pred).reduce((s, i) => s + i.amount, 0);
  const rows: [string, string][] = [
    ["Total diajukan", rp(sum((i) => i.group !== "rejected"))],
    ["Sudah dibayar / selesai", rp(sum((i) => i.group === "done" || i.status === "paid" || i.status === "partially_settled"))],
    ["Masih berjalan", rp(sum((i) => i.group === "in_progress" && i.status !== "paid" && i.status !== "partially_settled"))],
    ["Ditolak / dibatalkan", rp(sum((i) => i.group === "rejected"))],
  ];
  const y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40) + 6;
  autoTable(doc, {
    startY: y,
    body: rows,
    theme: "plain",
    styles: { fontSize: 9, cellPadding: 1 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 50 }, 1: { halign: "right", cellWidth: 40 } },
    margin: { left: pageWidth - 14 - 90 },
  });
  return doc;
}
