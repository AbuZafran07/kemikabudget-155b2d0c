import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { budgetBreakdown, readReportRows } from '@/lib/budget-reporting';
import type { BudgetLineCommitment } from './useBudgetPlanning';

export function useBudgetReportDetails(budgets: {id: string; allocated_amount: number; used_amount: number}[], commitments?: Map<string, BudgetLineCommitment>) {
  const { profile, role } = useAuth();
  const ids = budgets.map(b => b.id).sort();
  const query = useQuery({
    queryKey: ['budget-report-details', profile?.id, role, ids], enabled: ids.length > 0 && !!profile?.id,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data: rawCommitments, error: commitmentError } = await supabase.rpc('get_budget_line_commitments', {p_period_id: null});
      if (commitmentError) throw commitmentError;
      const storedCommitments = new Map<string, BudgetLineCommitment>((rawCommitments ?? []).map(r => [r.budget_id, {pending: Number(r.pending_amount), pendingRequest: Number(r.pending_request_amount), pendingCa: Number(r.pending_ca_amount), approvedUnpaid: Number(r.approved_unpaid_amount), held: Number(r.held_amount)}]));
      const movements: any[] = [], ledger: any[] = [], items: any[] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const [m, l, t] = await Promise.all([
          readReportRows(() => supabase.from('budget_movements').select('id,division_budget_id,movement_type,amount').in('division_budget_id', chunk).in('movement_type', ['top_up', 'transfer_in', 'transfer_out']).order('id')),
          readReportRows(() => supabase.from('budget_ledger').select('id,division_budget_id,entry_type,amount,reference_type').in('division_budget_id', chunk).in('entry_type', ['commitment_add', 'commitment_release']).order('id')),
          readReportRows(() => supabase.from('budget_topup_items').select('id,division_budget_id,amount,notes,topup:budget_topup_requests!inner(id,topup_number,title,reason,status,submitted_at,created_at,division:divisions(name),period:budget_periods(name,year))').in('division_budget_id', chunk).order('id')),
        ]);
        movements.push(...m); ledger.push(...l); items.push(...t);
      }
      return { movements, ledger, items, storedCommitments };
    },
  });
  const lines = new Map(budgets.map(b => [b.id, budgetBreakdown(b, query.data?.movements ?? [], query.data?.ledger ?? [], (query.data?.storedCommitments ?? commitments)?.get(b.id),
    (query.data?.items ?? []).filter(i => i.division_budget_id === b.id && i.topup?.status === 'submitted').reduce((s, i) => s + Number(i.amount), 0))]));
  const topups = new Map<string, any>();
  for (const item of query.data?.items ?? []) {
    const t = item.topup;
    if (!t) continue;
    if (!topups.has(t.id)) topups.set(t.id, { ...t, amount: 0, itemCount: 0 });
    const row = topups.get(t.id); row.amount += Number(item.amount); row.itemCount++;
  }
  return { ...query, lines, topups: [...topups.values()].sort((a,b) => b.created_at.localeCompare(a.created_at)) };
}
