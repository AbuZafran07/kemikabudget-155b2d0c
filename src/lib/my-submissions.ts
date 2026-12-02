// Gabungan pengajuan milik user (Pengajuan Dana, Cash Advance, Klaim Medical) untuk halaman "Pengajuan Saya".

export type SubmissionType = "request" | "cash_advance" | "medical";
export type SubmissionGroup = "draft" | "in_progress" | "done" | "rejected";

export interface TimelineStep {
  label: string;
  at: string | null;
  state: "done" | "current" | "todo" | "rejected";
}

export interface SubmissionItem {
  id: string;
  type: SubmissionType;
  number: string;
  title: string;
  amount: number;
  status: string;
  statusLabel: string;
  group: SubmissionGroup;
  createdAt: string;
  lastActivityAt: string;
  /** hari sejak langkah terakhir (untuk yang masih berjalan) */
  waitingDays: number | null;
  steps: TimelineStep[];
  rejectionReason: string | null;
  link: string;
  /** CA: batas laporan realisasi (yyyy-mm-dd) bila masih harus dilaporkan */
  settlementDue: string | null;
}

export interface RequestRow {
  id: string; request_number: string; description: string; amount: number; approved_amount: number | null;
  status: string; created_at: string; submitted_at: string | null; approved_at: string | null; rejected_at: string | null;
  paid_at: string | null; settled_at: string | null; rejection_reason: string | null;
}
export interface CashAdvanceRow {
  id: string; ca_number: string; purpose: string; total_amount: number; status: string; created_at: string;
  submitted_at: string | null; approved_at: string | null; rejected_at: string | null; paid_at: string | null; settled_at: string | null;
  rejection_reason: string | null; activity_end_date: string | null;
}
export interface MedicalRow {
  id: string; claim_number: string; patient_name: string; claim_amount: number; approved_amount: number | null; status: string;
  created_at: string; submitted_at: string | null; reviewed_hrga_at: string | null; reviewed_finance_at: string | null;
  approved_at: string | null; rejected_at: string | null; paid_at: string | null; closed_at: string | null; rejection_reason: string | null;
}

const DAY = 86_400_000;
const latest = (...dates: (string | null | undefined)[]) =>
  dates.filter(Boolean).sort().pop() ?? null;

export function daysBetween(fromIso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / DAY));
}

function buildSteps(defs: { label: string; at: string | null }[], rejectedAt: string | null, rejectedLabel = "Ditolak"): TimelineStep[] {
  const steps: TimelineStep[] = [];
  let currentAssigned = false;
  for (const d of defs) {
    if (d.at) steps.push({ label: d.label, at: d.at, state: "done" });
    else if (rejectedAt && !currentAssigned) {
      steps.push({ label: rejectedLabel, at: rejectedAt, state: "rejected" });
      currentAssigned = true;
      break;
    } else if (!currentAssigned) {
      steps.push({ label: d.label, at: null, state: "current" });
      currentAssigned = true;
    } else steps.push({ label: d.label, at: null, state: "todo" });
  }
  return steps;
}

const REQUEST_STATUS: Record<string, [string, SubmissionGroup]> = {
  draft: ["Draft", "draft"],
  submitted: ["Menunggu persetujuan", "in_progress"],
  under_review: ["Sedang ditinjau", "in_progress"],
  approved: ["Disetujui, menunggu pembayaran", "in_progress"],
  rejected: ["Ditolak", "rejected"],
  paid: ["Dibayar", "done"],
  settled: ["Selesai", "done"],
  cancelled: ["Dibatalkan", "rejected"],
};
const CA_STATUS: Record<string, [string, SubmissionGroup]> = {
  draft: ["Draft", "draft"],
  submitted: ["Menunggu persetujuan", "in_progress"],
  under_review: ["Sedang ditinjau", "in_progress"],
  approved: ["Disetujui, menunggu pembayaran", "in_progress"],
  rejected: ["Ditolak", "rejected"],
  paid: ["Dibayar, menunggu laporan realisasi", "in_progress"],
  partially_settled: ["Realisasi sebagian", "in_progress"],
  settled: ["Selesai", "done"],
  cancelled: ["Dibatalkan", "rejected"],
};
const MEDICAL_STATUS: Record<string, [string, SubmissionGroup]> = {
  draft: ["Draft", "draft"],
  submitted: ["Menunggu review HRGA", "in_progress"],
  review_hrga: ["Review HRGA", "in_progress"],
  review_finance: ["Review Finance", "in_progress"],
  approved: ["Disetujui, menunggu pembayaran", "in_progress"],
  rejected: ["Ditolak", "rejected"],
  paid: ["Dibayar", "done"],
  closed: ["Selesai", "done"],
  cancelled: ["Dibatalkan", "rejected"],
};

const statusOf = (map: Record<string, [string, SubmissionGroup]>, s: string): [string, SubmissionGroup] =>
  map[s] ?? [s, "in_progress"];

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildSubmissionItems(
  requests: RequestRow[], cashAdvances: CashAdvanceRow[], medical: MedicalRow[],
  opts: { now?: Date; settlementDueDays?: number } = {},
): SubmissionItem[] {
  const now = opts.now ?? new Date();
  const dueDays = opts.settlementDueDays ?? 7;
  const items: SubmissionItem[] = [];

  for (const r of requests) {
    const [statusLabel, group] = statusOf(REQUEST_STATUS, r.status);
    const last = latest(r.created_at, r.submitted_at, r.approved_at, r.rejected_at, r.paid_at, r.settled_at)!;
    items.push({
      id: r.id, type: "request", number: r.request_number, title: r.description,
      amount: Number(r.approved_amount ?? r.amount) || 0, status: r.status, statusLabel, group,
      createdAt: r.created_at, lastActivityAt: last,
      waitingDays: group === "in_progress" ? daysBetween(last, now) : null,
      steps: r.status === "draft" ? [] : buildSteps([
        { label: "Diajukan", at: r.submitted_at ?? r.created_at },
        { label: "Disetujui", at: r.approved_at },
        { label: "Dibayar", at: r.paid_at },
      ], r.status === "rejected" ? (r.rejected_at ?? last) : null),
      rejectionReason: r.status === "rejected" ? r.rejection_reason : null,
      link: `/requests?view=${r.id}`, settlementDue: null,
    });
  }

  for (const c of cashAdvances) {
    const [statusLabel, group] = statusOf(CA_STATUS, c.status);
    const last = latest(c.created_at, c.submitted_at, c.approved_at, c.rejected_at, c.paid_at, c.settled_at)!;
    const needsReport = (c.status === "paid" || c.status === "partially_settled") && !!c.activity_end_date;
    items.push({
      id: c.id, type: "cash_advance", number: c.ca_number, title: c.purpose,
      amount: Number(c.total_amount) || 0, status: c.status, statusLabel, group,
      createdAt: c.created_at, lastActivityAt: last,
      waitingDays: group === "in_progress" ? daysBetween(last, now) : null,
      steps: c.status === "draft" ? [] : buildSteps([
        { label: "Diajukan", at: c.submitted_at ?? c.created_at },
        { label: "Disetujui", at: c.approved_at },
        { label: "Dibayar", at: c.paid_at },
        { label: "Realisasi selesai", at: c.settled_at },
      ], c.status === "rejected" ? (c.rejected_at ?? last) : null),
      rejectionReason: c.status === "rejected" ? c.rejection_reason : null,
      link: `/cash-advance/${c.id}`,
      settlementDue: needsReport ? addDays(c.activity_end_date as string, dueDays) : null,
    });
  }

  for (const m of medical) {
    const [statusLabel, group] = statusOf(MEDICAL_STATUS, m.status);
    const last = latest(m.created_at, m.submitted_at, m.reviewed_hrga_at, m.reviewed_finance_at, m.approved_at, m.rejected_at, m.paid_at, m.closed_at)!;
    items.push({
      id: m.id, type: "medical", number: m.claim_number, title: m.patient_name,
      amount: Number(m.approved_amount ?? m.claim_amount) || 0, status: m.status, statusLabel, group,
      createdAt: m.created_at, lastActivityAt: last,
      waitingDays: group === "in_progress" ? daysBetween(last, now) : null,
      steps: m.status === "draft" ? [] : buildSteps([
        { label: "Diajukan", at: m.submitted_at ?? m.created_at },
        { label: "Review HRGA", at: m.reviewed_hrga_at },
        { label: "Review Finance", at: m.reviewed_finance_at },
        { label: "Disetujui", at: m.approved_at },
        { label: "Dibayar", at: m.paid_at },
      ], m.status === "rejected" ? (m.rejected_at ?? last) : null),
      rejectionReason: m.status === "rejected" ? m.rejection_reason : null,
      link: `/medical-reimbursement/${m.id}`, settlementDue: null,
    });
  }

  return items.sort((a, b) => (a.lastActivityAt < b.lastActivityAt ? 1 : -1));
}

export interface SubmissionSummary {
  waitingApprovalCount: number; waitingApprovalAmount: number;
  approvedUnpaidCount: number; approvedUnpaidAmount: number;
  paidThisMonthAmount: number; reportsDueCount: number;
}

export function summarize(items: SubmissionItem[], now = new Date()): SubmissionSummary {
  const ym = now.toISOString().slice(0, 7);
  const s: SubmissionSummary = {
    waitingApprovalCount: 0, waitingApprovalAmount: 0, approvedUnpaidCount: 0, approvedUnpaidAmount: 0,
    paidThisMonthAmount: 0, reportsDueCount: 0,
  };
  for (const i of items) {
    if (["submitted", "under_review", "review_hrga", "review_finance"].includes(i.status)) {
      s.waitingApprovalCount++; s.waitingApprovalAmount += i.amount;
    }
    if (i.status === "approved") { s.approvedUnpaidCount++; s.approvedUnpaidAmount += i.amount; }
    const paid = i.steps.find((st) => st.label === "Dibayar" && st.state === "done");
    if (paid?.at && paid.at.slice(0, 7) === ym) s.paidThisMonthAmount += i.amount;
    if (i.settlementDue) s.reportsDueCount++;
  }
  return s;
}

/** Item yang dibuat pada bulan tertentu (yyyy-mm), untuk ringkasan bulanan. */
export function itemsForMonth(items: SubmissionItem[], ym: string): SubmissionItem[] {
  return items.filter((i) => i.group !== "draft" && i.createdAt.slice(0, 7) === ym)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

export const TYPE_LABEL: Record<SubmissionType, string> = {
  request: "Pengajuan Dana",
  cash_advance: "Cash Advance",
  medical: "Klaim Medical",
};
