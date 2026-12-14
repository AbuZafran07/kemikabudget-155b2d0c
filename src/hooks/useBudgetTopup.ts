import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export type TopupStatus = 'draft' | 'submitted' | 'approved' | 'rejected';
export interface TopupItemInput { division_budget_id: string; amount: number; notes?: string }
export interface TopupForecastInput { month_start: string; amount: number; notes?: string }
export type TopupDocType = 'signed_letter' | 'forecast';
export interface TopupDocument { id: string; doc_type: TopupDocType; file_path: string; file_name: string;
  mime_type: string | null; file_size: number | null; created_at: string }
export const TOPUP_DOC_BUCKET = 'budget-topup-documents';
export const TOPUP_DOC_MAX = 10 * 1024 * 1024;
export const TOPUP_DOC_ACCEPT: Record<TopupDocType, string> = {
  signed_letter: 'application/pdf,image/jpeg,image/png,image/webp',
  forecast: 'application/pdf,image/jpeg,image/png,image/webp,.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv',
};
export interface TopupRow {
  id: string; topup_number: string; division_id: string; period_id: string; title: string; reason: string;
  reference_number: string | null; total_amount: number; status: TopupStatus; requester_id: string;
  submitted_at: string | null; approved_at: string | null; approval_note: string | null;
  rejection_reason: string | null; created_at: string;
  divisions?: { code: string; name: string } | null;
  budget_topup_items?: { id: string; division_budget_id: string; amount: number; notes: string | null;
    allocated_before: number | null; used_before: number | null;
    division_budgets?: { allocated_amount: number; used_amount: number; cost_categories?: { code: string; name: string } | null } | null }[];
  budget_topup_forecasts?: { id: string; month_start: string; amount: number; notes: string | null }[];
  budget_topup_documents?: TopupDocument[];
  budget_periods?: { name: string; year: number; start_date: string; end_date: string } | null;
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
        .select('*, divisions(code,name), budget_topup_items(id,division_budget_id,amount,notes,allocated_before,used_before, division_budgets(allocated_amount,used_amount, cost_categories(code,name))), budget_topup_forecasts(id,month_start,amount,notes), budget_topup_documents(id,doc_type,file_path,file_name,mime_type,file_size,created_at), budget_periods(name,year,start_date,end_date)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TopupRow[];
    },
  });

  const save = useMutation({
    mutationFn: async (p: { id?: string; division_id: string; period_id: string; title: string; reason: string;
      reference_number?: string; items: TopupItemInput[]; forecasts?: TopupForecastInput[]; submit: boolean }) => {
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
        const { error: fErr } = await db.from('budget_topup_forecasts').delete().eq('topup_id', id);
        if (fErr) throw fErr;
      }
      if (p.forecasts?.length) {
        const { error } = await db.from('budget_topup_forecasts').insert(p.forecasts.map((f) => ({ ...f, topup_id: id })));
        if (error) throw error;
      }
      if (p.items.length) {
        const { error } = await db.from('budget_topup_items').insert(p.items.map((i) => ({ ...i, topup_id: id })));
        if (error) throw error;
      }
      if (p.submit) {
        const { error } = await db.from('budget_topup_requests').update({ status: 'submitted' }).eq('id', id);
        if (error) throw error;
      }
      return { submitted: p.submit, id: id as string };
    },
    onSuccess: (r) => { invalidate(); toast({ title: r.submitted ? 'Permohonan top up diajukan' : 'Draft tersimpan',
      description: r.submitted ? undefined : 'Lanjutkan: cetak surat, tanda tangani, unggah, lalu Ajukan.' }); },
    onError: (e) => toast({ title: 'Gagal menyimpan', description: errMsg(e), variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data: docs } = await db.from('budget_topup_documents').select('file_path').eq('topup_id', id);
      const { data, error } = await db.from('budget_topup_requests').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Draft tidak dapat dihapus');
      const paths = (docs ?? []).map((d: { file_path: string }) => d.file_path);
      if (paths.length) await supabase.storage.from(TOPUP_DOC_BUCKET).remove(paths);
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

  const submitDraft = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await db.from('budget_topup_requests').update({ status: 'submitted' }).eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Permohonan tidak dapat diajukan (bukan milik Anda atau bukan Draft)');
    },
    onSuccess: () => { invalidate(); toast({ title: 'Permohonan top up diajukan' }); },
    onError: (e) => toast({ title: 'Gagal mengajukan', description: errMsg(e), variant: 'destructive' }),
  });

  const uploadDoc = useMutation({
    mutationFn: async (p: { topupId: string; type: TopupDocType; file: File; replace?: TopupDocument | null }) => {
      if (p.file.size > TOPUP_DOC_MAX) throw new Error('Ukuran file maksimal 10 MB');
      const ext = (p.file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${p.topupId}/${p.type}-${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(TOPUP_DOC_BUCKET).upload(path, p.file, { contentType: p.file.type || undefined });
      if (upErr) throw upErr;
      if (p.replace) {
        const { error: delErr } = await db.from('budget_topup_documents').delete().eq('id', p.replace.id);
        if (delErr) { await supabase.storage.from(TOPUP_DOC_BUCKET).remove([path]); throw delErr; }
      }
      const { data: u } = await supabase.auth.getUser();
      const { error } = await db.from('budget_topup_documents').insert({ topup_id: p.topupId, doc_type: p.type, file_path: path,
        file_name: p.file.name, mime_type: p.file.type || null, file_size: p.file.size, uploaded_by: u.user?.id });
      if (error) { await supabase.storage.from(TOPUP_DOC_BUCKET).remove([path]); throw error; }
      if (p.replace) await supabase.storage.from(TOPUP_DOC_BUCKET).remove([p.replace.file_path]);
    },
    onSuccess: (_, p) => { invalidate(); toast({ title: p.type === 'signed_letter' ? 'Surat bertanda tangan terunggah' : 'File forecast terunggah' }); },
    onError: (e) => toast({ title: 'Gagal mengunggah', description: errMsg(e), variant: 'destructive' }),
  });

  const deleteDoc = useMutation({
    mutationFn: async (d: TopupDocument) => {
      const { data, error } = await db.from('budget_topup_documents').delete().eq('id', d.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Dokumen tidak dapat dihapus (permohonan sudah diajukan)');
      await supabase.storage.from(TOPUP_DOC_BUCKET).remove([d.file_path]);
    },
    onSuccess: () => { invalidate(); toast({ title: 'Dokumen dihapus' }); },
    onError: (e) => toast({ title: 'Gagal menghapus dokumen', description: errMsg(e), variant: 'destructive' }),
  });

  return { list, save, remove, approve, reject, submitDraft, uploadDoc, deleteDoc };
}

export async function openTopupDocument(path: string) {
  const w = window.open('', '_blank');
  const { data, error } = await supabase.storage.from(TOPUP_DOC_BUCKET).createSignedUrl(path, 120);
  if (error || !data?.signedUrl) { w?.close(); throw error ?? new Error('File tidak ditemukan'); }
  if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
}
