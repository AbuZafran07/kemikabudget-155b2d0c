export interface BudgetBreakdown {
  initial: number; topup: number; transferIn: number; transferOut: number;
  allocated: number; used: number; pendingRequest: number; pendingCa: number;
  pending: number; approvedUnpaid: number; remaining: number; held: number;
  available: number; topupPending: number;
}
export interface BudgetMovement { division_budget_id: string; movement_type: string; amount: number }
export interface BudgetCommitment { division_budget_id: string; entry_type: string; amount: number; reference_type: string }
export function budgetBreakdown(
  budget: { id: string; allocated_amount: number; used_amount: number },
  movements: BudgetMovement[], ledger: BudgetCommitment[],
  commitments?: { pendingRequest: number; approvedUnpaid: number; held: number },
  topupPending = 0,
): BudgetBreakdown {
  const sums = { top_up: 0, transfer_in: 0, transfer_out: 0 };
  for (const m of movements) {
    if (m.division_budget_id === budget.id && Object.prototype.hasOwnProperty.call(sums, m.movement_type)) sums[m.movement_type] += Number(m.amount);
  }
  let netCa = 0;
  for (const l of ledger) {
    if (l.division_budget_id !== budget.id || !['cash_advance', 'settlement'].includes(l.reference_type)) continue;
    if (l.entry_type === 'commitment_add') netCa += Number(l.amount);
    if (l.entry_type === 'commitment_release') netCa -= Number(l.amount);
  }
  const allocated = Number(budget.allocated_amount), used = Number(budget.used_amount);
  const pendingRequest = Number(commitments?.pendingRequest ?? 0);
  const pendingCa = Math.max(0, netCa), pending = pendingRequest + pendingCa;
  const remaining = allocated - used, held = Number(commitments?.held ?? 0);
  return { initial: allocated - sums.top_up - sums.transfer_in + sums.transfer_out,
    topup: sums.top_up, transferIn: sums.transfer_in, transferOut: sums.transfer_out,
    allocated, used, pendingRequest, pendingCa, pending,
    approvedUnpaid: Number(commitments?.approvedUnpaid ?? 0), remaining, held,
    available: remaining - pending - held, topupPending };
}
export const BUDGET_COLUMNS = [
  ['initial', 'Pagu Awal*'], ['topup', 'Top Up Disetujui'], ['transferIn', 'Transfer Masuk'],
  ['transferOut', 'Transfer Keluar'], ['allocated', 'Pagu Berjalan'], ['used', 'Terpakai'],
  ['pendingRequest', 'Dana Menunggu Persetujuan'], ['pendingCa', 'Komitmen CA'],
  ['remaining', 'Sisa Buku'], ['held', 'Ditahan'], ['available', 'Sisa Bebas'], ['topupPending', 'Top Up Diajukan'],
] as const;
export const BUDGET_NOTE = '* Pagu Awal direkonstruksi dari pagu berjalan dikurangi top up dan transfer bersih yang tercatat; perubahan manual tanpa riwayat tidak dapat dipisahkan. Sisa Buku = Pagu Berjalan − Terpakai. Sisa Bebas = Sisa Buku − Dana Menunggu Persetujuan − Komitmen CA bersih − Ditahan. Disetujui belum dibayar sudah termasuk Terpakai. Top Up Diajukan belum menambah pagu. Angka anggaran adalah posisi terkini pada tahun/periode terpilih, bukan snapshot historis tanggal transaksi.';
export function sumBreakdowns(rows: BudgetBreakdown[]): BudgetBreakdown {
  return rows.reduce((total, row) => {
    for (const key of Object.keys(row) as (keyof BudgetBreakdown)[]) total[key] += row[key];
    return total;
  }, Object.fromEntries(Object.keys(budgetBreakdown({id: '', allocated_amount: 0, used_amount: 0}, [], [])).map(k => [k, 0])) as unknown as BudgetBreakdown);
}
/** Read every page under caller RLS; never present a silently capped financial total. */
export async function readReportRows<T = any>(makeQuery: () => any): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < 50_000; offset += 500) {
    const { data, error } = await makeQuery().range(offset, offset + 499);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 500) return rows;
  }
  throw new Error('Data laporan melebihi batas aman. Persempit filter agar seluruh data terbaca.');
}
export const EXPENSE_STATUSES = ['submitted', 'under_review', 'approved', 'paid', 'partially_settled', 'settled'];
export function expenseStatuses(filter: string) {
  return filter === 'all' ? EXPENSE_STATUSES : filter === 'submitted' ? ['submitted', 'under_review'] : [filter];
}
export function caExpenseAmount(ca: {status: string; total_amount: number; total_realized?: number | null}) {
  return ['settled', 'partially_settled'].includes(ca.status) ? Number(ca.total_realized ?? ca.total_amount) : Number(ca.total_amount);
}
