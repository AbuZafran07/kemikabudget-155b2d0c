import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

export interface BudgetLineCommitment {
  /** Pengajuan Dana (diajukan/ditinjau) + CA belum direalisasi */
  pending: number;
  pendingRequest: number;
  pendingCa: number;
  /** Pengajuan Dana disetujui tapi belum dibayar (sudah termasuk di Terpakai) */
  approvedUnpaid: number;
  /** Plafon yang masih ditahan Kontrol Pelepasan Anggaran */
  held: number;
}

export interface DivisionBudget {
  id: string;
  division_id: string;
  category_id: string;
  period_id: string;
  allocated_amount: number;
  used_amount: number;
  created_at: string;
  updated_at: string;
  divisions?: { code: string; name: string };
  cost_categories?: { code: string; name: string };
  budget_periods?: { name: string; year: number };
}

export interface BudgetPeriod {
  id: string;
  name: string;
  year: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
  is_closed: boolean;
}

export function useBudgetPlanning() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { role, profile } = useAuth();
  const isSuperAdminOrFinance = role === 'super_admin' || role === 'finance';

  // Fetch budget periods
  const { data: periods, isLoading: periodsLoading } = useQuery({
    queryKey: ['budget_periods'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('budget_periods')
        .select('*')
        .order('year', { ascending: false });

      if (error) throw error;
      return data as BudgetPeriod[];
    },
  });

  // Fetch division budgets with relations
  const { data: budgets, isLoading: budgetsLoading, refetch } = useQuery({
    queryKey: ['division_budgets', role, profile?.division_id],
    queryFn: async () => {
      let query = supabase
        .from('division_budgets')
        .select(`
          *,
          divisions (code, name),
          cost_categories (code, name),
          budget_periods (name, year)
        `)
        .order('divisions(name)', { ascending: true });

      // Filter by division for non-super_admin/finance users
      if (!isSuperAdminOrFinance && profile?.division_id) {
        query = query.eq('division_id', profile.division_id);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data as unknown as DivisionBudget[];
    },
    refetchInterval: 30_000,
  });

  // Dana per pos yang sedang diajukan / disetujui belum dibayar / ditahan Kontrol Pelepasan Anggaran
  const { data: commitments } = useQuery({
    queryKey: ['budget_line_commitments', role, profile?.division_id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_budget_line_commitments', { p_period_id: null });
      if (error) throw error;
      const map = new Map<string, BudgetLineCommitment>();
      (data ?? []).forEach((r) => map.set(r.budget_id, {
        pending: Number(r.pending_amount) || 0,
        pendingRequest: Number(r.pending_request_amount) || 0,
        pendingCa: Number(r.pending_ca_amount) || 0,
        approvedUnpaid: Number(r.approved_unpaid_amount) || 0,
        held: Number(r.held_amount) || 0,
      }));
      return map;
    },
    refetchInterval: 30_000,
  });

  // Fetch divisions
  const { data: divisions } = useQuery({
    queryKey: ['divisions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('divisions')
        .select('*')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      return data;
    },
  });

  // Fetch categories
  const { data: categories } = useQuery({
    queryKey: ['cost_categories', role],
    queryFn: async () => {
      let query = supabase
        .from('cost_categories')
        .select('*')
        .eq('is_active', true)
        .order('name');

      // Non-super_admin can only see public categories
      if (role !== 'super_admin') {
        query = query.eq('is_public', true);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data;
    },
  });

  // Create budget allocation
  const createBudget = useMutation({
    mutationFn: async ({
      divisionId,
      categoryId,
      periodId,
      allocatedAmount,
    }: {
      divisionId: string;
      categoryId: string;
      periodId: string;
      allocatedAmount: number;
    }) => {
      const { data, error } = await supabase
        .from('division_budgets')
        .insert({
          division_id: divisionId,
          category_id: categoryId,
          period_id: periodId,
          allocated_amount: allocatedAmount,
          used_amount: 0,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['division_budgets'] });
      toast({
        title: 'Berhasil',
        description: 'Alokasi anggaran berhasil dibuat',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Update budget allocation
  const updateBudget = useMutation({
    mutationFn: async ({
      budgetId,
      allocatedAmount,
    }: {
      budgetId: string;
      allocatedAmount: number;
    }) => {
      const { data, error } = await supabase
        .from('division_budgets')
        .update({
          allocated_amount: allocatedAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', budgetId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['division_budgets'] });
      toast({
        title: 'Berhasil',
        description: 'Alokasi anggaran berhasil diperbarui',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Delete budget allocation
  const deleteBudget = useMutation({
    mutationFn: async (budgetId: string) => {
      const { error } = await supabase
        .from('division_budgets')
        .delete()
        .eq('id', budgetId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['division_budgets'] });
      toast({
        title: 'Berhasil',
        description: 'Alokasi anggaran berhasil dihapus',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Calculate totals
  const activePeriod = periods?.find(p => p.is_active);
  const activeBudgets = budgets?.filter(b => b.period_id === activePeriod?.id) || [];
  const totalAllocated = activeBudgets.reduce((sum, b) => sum + b.allocated_amount, 0);
  const totalUsed = activeBudgets.reduce((sum, b) => sum + b.used_amount, 0);
  const totalRemaining = totalAllocated - totalUsed;

  return {
    periods,
    budgets,
    commitments,
    divisions,
    categories,
    activePeriod,
    isLoading: periodsLoading || budgetsLoading,
    refetch,
    createBudget,
    updateBudget,
    deleteBudget,
    totalAllocated,
    totalUsed,
    totalRemaining,
    isSuperAdminOrFinance,
  };
}
