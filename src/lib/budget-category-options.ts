// Pilihan kategori pada form "Buat Budget Baru" (Rencana Anggaran).
// Kategori biaya tidak terikat ke divisi, jadi daftar disaring memakai riwayat:
// kategori yang pernah dianggarkan untuk divisi itu (periode mana pun).
// Kategori yang sudah punya budget pada divisi + periode terpilih disembunyikan agar tidak dobel.

export interface CategoryLike {
  id: string;
  name: string;
}

export interface BudgetLineLike {
  division_id: string;
  category_id: string;
  period_id: string;
}

export interface CategoryOptionsResult<T extends CategoryLike> {
  options: T[];
  /** true bila daftar sedang disaring berdasarkan riwayat divisi */
  filtered: boolean;
  /** jumlah kategori riwayat divisi yang disembunyikan karena sudah ada budget di periode ini */
  alreadyBudgeted: number;
  /** jumlah kategori lain yang bisa dimunculkan dengan "Tampilkan semua kategori" */
  hiddenCount: number;
}

export function getBudgetCategoryOptions<T extends CategoryLike>(
  categories: T[],
  budgets: BudgetLineLike[],
  divisionId: string | undefined,
  periodId: string | undefined,
  showAll: boolean,
): CategoryOptionsResult<T> {
  if (!divisionId) {
    return { options: categories, filtered: false, alreadyBudgeted: 0, hiddenCount: 0 };
  }
  const usedInPeriod = new Set(
    budgets.filter((b) => b.division_id === divisionId && b.period_id === periodId).map((b) => b.category_id),
  );
  const history = new Set(budgets.filter((b) => b.division_id === divisionId).map((b) => b.category_id));
  const available = categories.filter((c) => !usedInPeriod.has(c.id));

  if (showAll || history.size === 0) {
    return {
      options: available,
      filtered: false,
      alreadyBudgeted: usedInPeriod.size,
      hiddenCount: 0,
    };
  }
  const options = available.filter((c) => history.has(c.id));
  return {
    options,
    filtered: true,
    alreadyBudgeted: categories.filter((c) => history.has(c.id) && usedInPeriod.has(c.id)).length,
    hiddenCount: available.length - options.length,
  };
}
