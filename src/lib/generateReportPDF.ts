import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BUDGET_COLUMNS, BUDGET_NOTE, sumBreakdowns, type BudgetBreakdown } from './budget-reporting';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface BudgetReportData extends Partial<BudgetBreakdown> {
  division: string;
  category: string;
  allocated: number;
  used: number;
  remaining: number;
  utilization: string;
}

interface ExpenseReportData {
  request_number: string;
  division: string;
  category: string;
  description: string;
  amount: number;
  status: string;
  requester: string;
  date: string;
}

interface OverBudgetData {
  division: string;
  category: string;
  allocated: number;
  used: number;
  over: number;
  percentage: string;
}

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
};

const addHeader = (doc: jsPDF, title: string, subtitle?: string) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  
  // Company header
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('PT. KEMIKA KARYA PRATAMA', pageWidth / 2, 20, { align: 'center' });
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Expense Budget & Approval System', pageWidth / 2, 26, { align: 'center' });
  
  // Line separator
  doc.setLineWidth(0.5);
  doc.line(14, 30, pageWidth - 14, 30);
  
  // Report title
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(title, pageWidth / 2, 40, { align: 'center' });
  
  if (subtitle) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(subtitle, pageWidth / 2, 46, { align: 'center' });
  }
};

const addFooter = (doc: jsPDF) => {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(128);
    
    const printDate = format(new Date(), 'dd MMMM yyyy HH:mm', { locale: localeId });
    doc.text(`Dicetak: ${printDate}`, 14, pageHeight - 10);
    doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - 14, pageHeight - 10, { align: 'right' });
  }
};

export const generateBudgetReportPDF = (
  data: BudgetReportData[],
  filters: { year: string; division?: string; periodFrom?: Date; periodTo?: Date; periodLabel?: string }
): void => {
  const doc = new jsPDF({orientation: 'landscape', format: 'a4'});
  const subtitle = `${filters.periodLabel || `Tahun ${filters.year}`}${filters.division ? ` | ${filters.division}` : ''}`;
  addHeader(doc, 'LAPORAN RINCIAN ANGGARAN', subtitle);
  doc.setFontSize(7);
  doc.text(doc.splitTextToSize(BUDGET_NOTE, doc.internal.pageSize.getWidth()-28), 14, 54);
  const groups = new Map<string, BudgetReportData[]>();
  data.forEach(row=>{if(!groups.has(row.division)) groups.set(row.division,[]);groups.get(row.division)!.push(row);});
  const body: any[] = [];
  const currencyCells = (row: Partial<BudgetBreakdown>) => BUDGET_COLUMNS.map(([key])=>formatCurrency(Number(row[key] ?? 0)));
  const totals = (rows: BudgetReportData[]) => sumBreakdowns(rows.map(r=>Object.fromEntries(BUDGET_COLUMNS.map(([k])=>[k,Number(r[k] ?? 0)])) as unknown as BudgetBreakdown));
  for(const [division, rows] of groups) {
    body.push([{content:division,colSpan:13,styles:{fontStyle:'bold',fillColor:[230,240,230]}}]);
    rows.forEach(r=>body.push([r.category,...currencyCells(r)]));
    body.push([{content:`Subtotal ${division}`,styles:{fontStyle:'bold'}},...currencyCells(totals(rows))]);
  }
  body.push(['TOTAL KESELURUHAN',...currencyCells(totals(data))]);
  autoTable(doc, {startY:76, head:[['Pos Anggaran',...BUDGET_COLUMNS.map(([,label])=>label)]],body,theme:'grid',
    styles:{fontSize:6.2,cellPadding:1.4,overflow:'linebreak'},headStyles:{fillColor:[41,98,65]},
    margin:{left:14,right:14,bottom:20},columnStyles:{0:{cellWidth:32}},
    didParseCell:h=>{if(h.column.index>0) h.cell.styles.halign='right';}});
  if(groups.size>1) {
    doc.addPage(); addHeader(doc,'RINGKASAN TOTAL PER DIVISI',subtitle);
    autoTable(doc,{startY:55,head:[['Divisi',...BUDGET_COLUMNS.map(([,label])=>label)]],
      body:[...[...groups].map(([div,rows])=>[div,...currencyCells(totals(rows))]),['TOTAL KESELURUHAN',...currencyCells(totals(data))]],
      theme:'grid',styles:{fontSize:6.2,cellPadding:1.4},headStyles:{fillColor:[41,98,65]},margin:{left:14,right:14,bottom:20},columnStyles:{0:{cellWidth:32}}});
  }
  addFooter(doc);
  doc.save(`Laporan_Anggaran_${filters.year}_${format(new Date(),'yyyyMMdd_HHmmss')}.pdf`);
};

export const generateTopupPipelinePDF = (data: any[], filters: {year:string;division?:string}):void => {
  const doc = new jsPDF({orientation:'landscape',format:'a4'});
  addHeader(doc,'REKAP PERMOHONAN TOP UP',`Tahun ${filters.year}${filters.division ? ` | ${filters.division}` : ''}`);
  doc.setFontSize(9); doc.text('Nilai mengikuti pos terfilter. Permohonan Diajukan belum menambah pagu aktif.',14,55);
  autoTable(doc,{startY:62,head:[['Nomor','Divisi','Perihal','Alasan','Pos','Nominal','Status','Tanggal']],body:data.map(t=>[t.topup_number,t.division?.name || '-',t.title,t.reason,t.itemCount,formatCurrency(t.amount),t.status,format(new Date(t.submitted_at || t.created_at),'dd/MM/yyyy')]),
    styles:{fontSize:8,overflow:'linebreak'},headStyles:{fillColor:[41,98,65]},margin:{bottom:20}});
  addFooter(doc);doc.save(`Permohonan_Top_Up_${filters.year}.pdf`);
};

export const generateExpenseReportPDF = (
  data: ExpenseReportData[],
  filters: { dateFrom?: string; dateTo?: string; division?: string; category?: string }
): void => {
  const doc = new jsPDF({orientation:'landscape',format:'a4'});
  
  let subtitle = '';
  if (filters.dateFrom && filters.dateTo) {
    subtitle = `${filters.dateFrom} - ${filters.dateTo}`;
  }
  if (filters.division) {
    subtitle += subtitle ? ` | ${filters.division}` : filters.division;
  }
  
  addHeader(doc, 'LAPORAN DETAIL PENGELUARAN', subtitle || undefined);
  
  // Summary
  const totalAmount = data.reduce((sum, d) => sum + d.amount, 0);
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
  
  let y = 55;
  doc.text(`Total Transaksi: ${data.length}`, 14, y);
  doc.text(`Total Nilai Berkas (termasuk pengajuan): ${formatCurrency(totalAmount)}`, 100, y);
  
  // Table
  autoTable(doc, {
    startY: y + 10,
    head: [['No. Request', 'Divisi', 'Kategori', 'Deskripsi', 'Jumlah', 'Status', 'Pemohon', 'Tanggal']],
    body: data.map(row => [
      row.request_number,
      row.division,
      row.category,
      row.description,
      formatCurrency(row.amount),
      row.status,
      row.requester,
      row.date,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [34, 139, 34],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    bodyStyles: {
      fontSize: 7,
    },
    columnStyles: {
      0: { cellWidth: 28 },
      1: { cellWidth: 22 },
      2: { cellWidth: 22 },
      3: { cellWidth: 60 },
      4: { cellWidth: 25, halign: 'right' },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 35 },
      7: { cellWidth: 22 },
    },
    alternateRowStyles: {
      fillColor: [245, 245, 245],
    },
  });
  
  addFooter(doc);
  doc.save(`Laporan_Pengeluaran_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
};

export const generateOverBudgetReportPDF = (
  data: OverBudgetData[],
  filters: { year: string; division?: string }
): void => {
  const doc = new jsPDF();
  
  const subtitle = `Tahun ${filters.year}${filters.division ? ` - ${filters.division}` : ''}`;
  addHeader(doc, 'LAPORAN BUDGET MELEBIHI ALOKASI', subtitle);
  
  if (data.length === 0) {
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text('Tidak ada budget yang melebihi alokasi.', 14, 55);
  } else {
    // Summary
    const totalOver = data.reduce((sum, d) => sum + d.over, 0);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0);
    
    let y = 55;
    doc.text(`Jumlah Item Over Budget: ${data.length}`, 14, y);
    doc.text(`Total Kelebihan: ${formatCurrency(totalOver)}`, 100, y);
    
    // Table
    autoTable(doc, {
      startY: y + 10,
      head: [['Divisi', 'Kategori', 'Alokasi', 'Terpakai', 'Kelebihan', '%']],
      body: data.map(row => [
        row.division,
        row.category,
        formatCurrency(row.allocated),
        formatCurrency(row.used),
        formatCurrency(row.over),
        row.percentage,
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: [220, 53, 69],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 9,
      },
      bodyStyles: {
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 35 },
        2: { cellWidth: 30, halign: 'right' },
        3: { cellWidth: 30, halign: 'right' },
        4: { cellWidth: 30, halign: 'right', textColor: [220, 53, 69] },
        5: { cellWidth: 20, halign: 'center', textColor: [220, 53, 69] },
      },
      alternateRowStyles: {
        fillColor: [255, 245, 245],
      },
    });
  }
  
  addFooter(doc);
  doc.save(`Laporan_Over_Budget_${filters.year}_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
};

export const generateCategoryAnalysisPDF = (
  data: Array<{
    name: string;
    code: string;
    allocated: number;
    used: number;
    remaining: number;
    utilization: number;
  }>,
  filters: { year: string; division?: string }
): void => {
  const doc = new jsPDF();
  
  const subtitle = `Tahun ${filters.year}${filters.division ? ` - ${filters.division}` : ''}`;
  addHeader(doc, 'LAPORAN ANALISIS PER KATEGORI', subtitle);
  
  // Summary
  const totalAllocated = data.reduce((sum, d) => sum + d.allocated, 0);
  const totalUsed = data.reduce((sum, d) => sum + d.used, 0);
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
  
  let y = 55;
  doc.text(`Total Kategori: ${data.length}`, 14, y);
  doc.text(`Total Anggaran: ${formatCurrency(totalAllocated)}`, 80, y);
  doc.text(`Total Terpakai: ${formatCurrency(totalUsed)}`, 150, y);
  
  // Table
  autoTable(doc, {
    startY: y + 10,
    head: [['Kode', 'Kategori', 'Alokasi', 'Terpakai', 'Sisa', 'Utilisasi']],
    body: data.map(row => [
      row.code,
      row.name,
      formatCurrency(row.allocated),
      formatCurrency(row.used),
      formatCurrency(row.remaining),
      `${row.utilization.toFixed(1)}%`,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [34, 139, 34],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 45 },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 30, halign: 'right' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 25, halign: 'center' },
    },
    alternateRowStyles: {
      fillColor: [245, 245, 245],
    },
  });
  
  addFooter(doc);
  doc.save(`Laporan_Kategori_${filters.year}_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
};

// ========== MEDICAL REIMBURSEMENT REPORT ==========

interface MedicalEmployeeData {
  employee: string;
  entitlement: number;
  used: number;
  remaining: number;
  claims: number;
  utilization: number;
}

interface MedicalMonthlyData {
  name: string;
  claimed: number;
  approved: number;
  paid: number;
  count: number;
}

interface MedicalKPI {
  totalEntitlement: number;
  totalUsed: number;
  totalRemaining: number;
  totalClaimCount: number;
  pendingCount: number;
  paidCount: number;
}

export const generateMedicalReportPDF = (
  employeeData: MedicalEmployeeData[],
  monthlyData: MedicalMonthlyData[],
  kpi: MedicalKPI,
  filters: { year: string }
): void => {
  const doc = new jsPDF();

  addHeader(doc, 'LAPORAN MEDICAL REIMBURSEMENT', `Tahun ${filters.year}`);

  // KPI Summary
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);

  let y = 55;
  doc.text(`Total Hak Medis: ${formatCurrency(kpi.totalEntitlement)}`, 14, y);
  doc.text(`Terpakai: ${formatCurrency(kpi.totalUsed)}`, 110, y);
  y += 6;
  doc.text(`Sisa: ${formatCurrency(kpi.totalRemaining)}`, 14, y);
  doc.text(`Total Klaim: ${kpi.totalClaimCount} (Pending: ${kpi.pendingCount}, Dibayar: ${kpi.paidCount})`, 110, y);
  y += 4;

  // Monthly summary table
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  y += 6;
  doc.text('Ringkasan Bulanan', 14, y);

  autoTable(doc, {
    startY: y + 4,
    head: [['Bulan', 'Jumlah Klaim', 'Diajukan', 'Disetujui', 'Dibayar']],
    body: monthlyData.map(m => [
      m.name,
      m.count.toString(),
      formatCurrency(m.claimed),
      formatCurrency(m.approved),
      formatCurrency(m.paid),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [220, 53, 69], textColor: 255, fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 7 },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 25, halign: 'center' },
      2: { cellWidth: 35, halign: 'right' },
      3: { cellWidth: 35, halign: 'right' },
      4: { cellWidth: 35, halign: 'right' },
    },
    alternateRowStyles: { fillColor: [255, 245, 245] },
  });

  // Employee detail table - new page
  doc.addPage();
  addHeader(doc, 'DETAIL PER KARYAWAN', `Tahun ${filters.year}`);

  autoTable(doc, {
    startY: 55,
    head: [['Karyawan', 'Hak Medis', 'Terpakai', 'Sisa', 'Klaim', 'Utilisasi']],
    body: employeeData.map(row => [
      row.employee,
      formatCurrency(row.entitlement),
      formatCurrency(row.used),
      formatCurrency(row.remaining),
      row.claims.toString(),
      `${row.utilization.toFixed(1)}%`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [220, 53, 69], textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 45 },
      1: { cellWidth: 30, halign: 'right' },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 30, halign: 'right' },
      4: { cellWidth: 15, halign: 'center' },
      5: { cellWidth: 25, halign: 'center' },
    },
    alternateRowStyles: { fillColor: [255, 245, 245] },
  });

  addFooter(doc);
  doc.save(`Laporan_Medical_${filters.year}_${format(new Date(), 'yyyyMMdd_HHmmss')}.pdf`);
};