import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export type TopupStatus = 'draft' | 'submitted' | 'approved' | 'rejected';
export interface TopupItemInput { division_budget_id: string; amount: number; notes?: string }
export interface TopupRow {
  id: string; topup_number: string; division_id: string; period_id: string; title: string; reason: string;
  reference_number: string | null; total_amount: number; status: TopupStatus; requester_id: string;
  submitted_at: string | null; approved_at: string | null; approval_note: string | null;
  rejection_reason: string | null; created_at: string;
  divisions?: { code: string; name: string } | null;
  budget_topup_items?: { id: string; division_budget_id: string; amount: number; notes: string | null;
    allocated_before: number | null; used_before: number | null;
    division_budgets?: { allocated_amount: number; used_amount: number; cost_categories?: { code: string; name: string } | null } | null }[];
}

const db = supabase as any;
const errMsg = (e: any) => e?.message || 'Terjadi kesalahan';

export function useBudgetTopup() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['budget_topups'] });
    qc.invalidateQueries({ queryKey: ['division_budgets'] });
  };

  const list = useQuery({
    queryKey: ['budget_topups'],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await db.from('budget_topup_requests')
        .select('*, divisions(code,name), budget_topup_items(id,division_budget_id,amount,notes,allocated_before,used_before, division_budgets(allocated_amount,used_amount, cost_categories(code,name)))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TopupRow[];
    },
  });

  const save = useMutation({
    mutationFn: async (p: { id?: string; division_id: string; period_id: string; title: string; reason: string;
      reference_number?: string; items: TopupItemInput[]; submit: boolean }) => {
      let id = p.id;
      const header = { title: p.title.trim(), reason: p.reason.trim(), reference_number: p.reference_number?.trim() || null };
      if (!id) {
        const { data: u } = await supabase.auth.getUser();
        const { data, error } = await db.from('budget_topup_requests')
          .insert({ ...header, division_id: p.division_id, period_id: p.period_id, requester_id: u.user?.id })
          .select('id').single();
        if (error) throw error;
        id = data.id;
      } else {
        const { data, error } = await db.from('budget_topup_requests').update(header).eq('id', id).select('id');
        if (error) throw error;
        if (!data?.length) throw new Error('Draft tidak dapat diubah (bukan milik Anda atau sudah diajukan)');
        const { error: dErr } = await db.from('budget_topup_items').delete().eq('topup_id', id);
        if (dErr) throw dErr;
      }
      if (p.items.length) {
        const { error } = await db.from('budget_topup_items').insert(p.items.map((i) => ({ ...i, topup_id: id })));
        if (error) throw error;
      }
      if (p.submit) {
        const { error } = await db.from('budget_topup_requests').update({ status: 'submitted' }).eq('id', id);
        if (error) throw error;
      }
      return p.submit;
    },
    onSuccess: (submitted) => { invalidate(); toast({ title: submitted ? 'Permohonan top up diajukan' : 'Draft tersimpan' }); },
    onError: (e) => toast({ title: 'Gagal menyimpan', description: errMsg(e), variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await db.from('budget_topup_requests').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Draft tidak dapat dihapus');
    },
    onSuccess: () => { invalidate(); toast({ title: 'Draft dihapus' }); },
    onError: (e) => toast({ title: 'Gagal menghapus', description: errMsg(e), variant: 'destructive' }),
  });

  const approve = useMutation({
    mutationFn: async (p: { id: string; note?: string }) => {
      const { error } = await db.rpc('approve_budget_topup', { p_topup_id: p.id, p_note: p.note || null });
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: 'Top up disetujui, pagu pos sudah bertambah' }); },
    onError: (e) => toast({ title: 'Gagal menyetujui', description: errMsg(e), variant: 'destructive' }),
  });

  const reject = useMutation({
    mutationFn: async (p: { id: string; reason: string }) => {
      const { error } = await db.rpc('reject_budget_topup', { p_topup_id: p.id, p_reason: p.reason });
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: 'Permohonan ditolak' }); },
    onError: (e) => toast({ title: 'Gagal menolak', description: errMsg(e), variant: 'destructive' }),
  });

  return { list, save, remove, approve, reject };
}
