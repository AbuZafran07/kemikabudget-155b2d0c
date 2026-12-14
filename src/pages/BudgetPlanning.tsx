import { useState, useMemo } from "react";
import { useBudgetReportDetails } from '@/hooks/useBudgetReportDetails';
import BudgetBreakdownTable from '@/components/reports/BudgetBreakdownTable';
import { BUDGET_COLUMNS } from '@/lib/budget-reporting';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  Building2,
  Upload,
  Download,
  Filter,
  Calculator,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useBudgetPlanning, DivisionBudget } from "@/hooks/useBudgetPlanning";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/contexts/LanguageContext";
import { TablePagination } from "@/components/common/TablePagination";
import { useAuth } from "@/contexts/AuthContext";
import { csvCell, downloadCSV } from "@/lib/exportUtils";
import { generateBudgetPlanningPDF } from "@/lib/generateBudgetPlanningPDF";
import { getBudgetCategoryOptions } from "@/lib/budget-category-options";
import { format } from "date-fns";
import { FileText } from "lucide-react";


const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

const BudgetPlanning = () => {

  const {
    budgets,
    commitments,
    divisions,
    categories,
    periods,
    activePeriod,
    isLoading,
    createBudget,
    updateBudget,
    deleteBudget,
    totalAllocated,
    isSuperAdminOrFinance,
  } = useBudgetPlanning();

  const { t, language } = useLanguage();
  const { role } = useAuth();
  const isSuperAdmin = role === 'super_admin';

  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>(activePeriod?.id || "active");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Dialog states
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<DivisionBudget | null>(null);

  // Form states
  const [formPeriodId, setFormPeriodId] = useState(activePeriod?.id || "");
  const [formDivisionId, setFormDivisionId] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formStatus, setFormStatus] = useState("draft");
  const [showAllCategories, setShowAllCategories] = useState(false);

  // Kategori yang ditawarkan di form: riwayat divisi terpilih, tanpa yang sudah dianggarkan di periode ini
  const categoryOptions = useMemo(
    () => getBudgetCategoryOptions(categories ?? [], budgets ?? [], formDivisionId || undefined,
      formPeriodId || activePeriod?.id, showAllCategories),
    [categories, budgets, formDivisionId, formPeriodId, activePeriod?.id, showAllCategories],
  );
  const handleFormDivisionChange = (value: string) => {
    setFormDivisionId(value);
    setFormCategoryId("");
    setShowAllCategories(false);
  };
  const handleFormPeriodChange = (value: string) => {
    setFormPeriodId(value);
    setFormCategoryId("");
  };

  // Get unique years from periods
  const years = [...new Set(periods?.map(p => p.year) || [])].sort((a, b) => b - a);

  // Filter budgets
  const filteredBudgets = useMemo(() => {
    return budgets?.filter((budget) => {
      const matchesDivision = divisionFilter === "all" || budget.division_id === divisionFilter;
      const matchesPeriod = yearFilter === "active" 
        ? budget.period_id === activePeriod?.id
        : budget.period_id === yearFilter;
      return matchesDivision && matchesPeriod;
    }) || [];
  }, [budgets, divisionFilter, yearFilter, activePeriod?.id]);

  // Reset to page 1 when filter changes
  useMemo(() => {
    setCurrentPage(1);
  }, [divisionFilter, yearFilter]);

  // Paginated budgets
  const paginatedBudgets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBudgets.slice(start, start + pageSize);
  }, [filteredBudgets, currentPage, pageSize]);

  // Calculate stats from filtered data
  const totalBudgets = filteredBudgets.length;
  const filteredTotalAllocated = filteredBudgets.reduce((sum, b) => sum + b.allocated_amount, 0);
  const reportDetails = useBudgetReportDetails(filteredBudgets, commitments);
  const lineInfo = (b: DivisionBudget) => reportDetails.lines.get(b.id)!;
  const filteredTotalUsed = filteredBudgets.reduce((sum, b) => sum + b.used_amount, 0);
  const filteredTotalPending = filteredBudgets.reduce((sum, b) => sum + lineInfo(b).pending, 0);
  const filteredTotalApprovedUnpaid = filteredBudgets.reduce((sum, b) => sum + lineInfo(b).approvedUnpaid, 0);
  const filteredTotalAvailable = filteredBudgets.reduce((s,b)=>s+lineInfo(b).available,0);
  const idr = (n: number) => formatCurrency(n);

  const renderUsedCell = (b: DivisionBudget) => {
    const info = lineInfo(b);
    return (
      <>
        {formatCurrency(b.used_amount)}
        {info.approvedUnpaid > 0 && (
          <div className="text-xs text-muted-foreground">
            {language === 'id' ? `termasuk ${idr(info.approvedUnpaid)} belum dibayar` : `incl. ${idr(info.approvedUnpaid)} unpaid`}
          </div>
        )}
      </>
    );
  };
  const renderPendingCell = (b: DivisionBudget) => {
    const info = lineInfo(b);
    if (info.pending <= 0) return <span className="text-muted-foreground">-</span>;
    return (
      <span title={language === 'id'
        ? `Pengajuan Dana menunggu persetujuan: ${idr(info.pendingRequest)}\nCash Advance belum direalisasi: ${idr(info.pendingCa)}`
        : `Fund requests awaiting approval: ${idr(info.pendingRequest)}\nCash advances not yet settled: ${idr(info.pendingCa)}`}>
        <span className="text-warning font-medium">{formatCurrency(info.pending)}</span>
      </span>
    );
  };
  const renderAvailableCell = (b: DivisionBudget) => {
    const info = lineInfo(b);
    return (
      <>
        <span className={info.available < 0 ? 'text-destructive' : info.available > 0 ? 'text-success' : ''}>
          {formatCurrency(info.available)}
        </span>
        {info.held > 0 && (
          <div className="text-xs text-muted-foreground">
            {language === 'id' ? `${idr(info.held)} ditahan Kontrol Pelepasan Anggaran` : `${idr(info.held)} held by release control`}
          </div>
        )}
      </>
    );
  };

  const handleExport = () => {
    const headers = ['Periode', 'Tahun', 'Kode Divisi', 'Divisi', 'Kode Kategori', 'Kategori', ...BUDGET_COLUMNS.map(([,label])=>`${label} (IDR)`), 'Disetujui Belum Dibayar (IDR)', 'Utilisasi (%)'];
    const rows = filteredBudgets.map((b) => {
      const info = lineInfo(b);
      const util = b.allocated_amount > 0 ? ((b.used_amount / b.allocated_amount) * 100).toFixed(1) : '0';
      return [
        b.budget_periods?.name, b.budget_periods?.year, b.divisions?.code, b.divisions?.name,
        b.cost_categories?.code, b.cost_categories?.name, ...BUDGET_COLUMNS.map(([k])=>info[k]),
        info.approvedUnpaid, util,
      ].map(csvCell).join(',');
    });
    const csv = [headers.map(csvCell).join(','), ...rows].join('\n');
    downloadCSV(csv, `rencana_anggaran_${format(new Date(), 'yyyyMMdd_HHmmss')}.csv`);
  };

  const handleExportPDF = () => {
    const periodLabel = yearFilter === "active"
      ? `${activePeriod?.name || ''} (${activePeriod?.year || ''})`
      : (() => {
          const p = periods?.find(p => p.id === yearFilter);
          return p ? `${p.name} (${p.year})` : '-';
        })();
    const divisionLabel = divisionFilter === "all"
      ? undefined
      : divisions?.find(d => d.id === divisionFilter)?.name;
    generateBudgetPlanningPDF(filteredBudgets, { periodLabel, divisionLabel }, reportDetails.lines);
  };

  // Group by division for "Per Divisi" tab
  const groupedBudgets = filteredBudgets.reduce((acc, budget) => {
    const divisionName = budget.divisions?.name || 'Unknown';
    if (!acc[divisionName]) {
      acc[divisionName] = {
        budgets: [],
        total: 0,
        used: 0,
      };
    }
    acc[divisionName].budgets.push(budget);
    acc[divisionName].total += budget.allocated_amount;
    acc[divisionName].used += budget.used_amount;
    return acc;
  }, {} as Record<string, { budgets: DivisionBudget[]; total: number; used: number }>);

  const handleCreate = async () => {
    const periodToUse = formPeriodId || activePeriod?.id;
    if (!formDivisionId || !formCategoryId || !formAmount || !periodToUse) return;

    await createBudget.mutateAsync({
      divisionId: formDivisionId,
      categoryId: formCategoryId,
      periodId: periodToUse,
      allocatedAmount: parseFloat(formAmount),
    });

    setIsCreateDialogOpen(false);
    resetForm();
  };

  const handleEdit = (budget: DivisionBudget) => {
    setSelectedBudget(budget);
    setFormAmount(budget.allocated_amount.toString());
    setIsEditDialogOpen(true);
  };

  const handleUpdate = async () => {
    if (!selectedBudget || !formAmount) return;

    await updateBudget.mutateAsync({
      budgetId: selectedBudget.id,
      allocatedAmount: parseFloat(formAmount),
    });

    setIsEditDialogOpen(false);
    setSelectedBudget(null);
    resetForm();
  };

  const handleDeleteClick = (budget: DivisionBudget) => {
    setSelectedBudget(budget);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!selectedBudget) return;

    await deleteBudget.mutateAsync(selectedBudget.id);

    setIsDeleteDialogOpen(false);
    setSelectedBudget(null);
  };

  const resetForm = () => {
    setFormPeriodId(activePeriod?.id || "");
    setFormDivisionId("");
    setFormCategoryId("");
    setFormAmount("");
    setFormStatus("draft");
    setShowAllCategories(false);
  };

  const openCreateDialog = () => {
    resetForm();
    setIsCreateDialogOpen(true);
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const selectedYear = yearFilter === "active" 
    ? activePeriod?.year 
    : periods?.find(p => p.id === yearFilter)?.year;

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Budget Planning</h1>
          <p className="text-muted-foreground mt-1">
            {language === 'id' 
              ? (isSuperAdminOrFinance ? 'Kelola anggaran per divisi dan kategori' : 'Lihat anggaran divisi Anda')
              : (isSuperAdminOrFinance ? 'Manage budget by division and category' : 'View your division budget')
            }
          </p>
        </div>
        {isSuperAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2">
              <Upload className="h-4 w-4" />
              Import
            </Button>
            <Button variant="outline" className="gap-2" onClick={handleExport} disabled={filteredBudgets.length === 0 || reportDetails.isLoading || !!reportDetails.error}>
              <Download className="h-4 w-4" />
              Export
            </Button>
            <Button variant="outline" className="gap-2" onClick={handleExportPDF} disabled={filteredBudgets.length === 0 || reportDetails.isLoading || !!reportDetails.error}>
              <FileText className="h-4 w-4" />
              Export PDF
            </Button>
            <Button className="gap-2" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              {language === 'id' ? 'Buat Budget' : 'Create Budget'}
            </Button>
          </div>
        )}
      </div>

      {/* Filters — filter tahun untuk semua user (lihat tahun lalu / tahun depan), filter divisi hanya Super Admin & Finance */}
      <div className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <Select 
              value={yearFilter} 
              onValueChange={(val) => setYearFilter(val)}
            >
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="Tahun" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">
                  {activePeriod?.year || (language === 'id' ? 'Aktif' : 'Active')}
                </SelectItem>
                {periods?.map((period) => (
                  <SelectItem key={period.id} value={period.id}>
                    {period.year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isSuperAdminOrFinance && (
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={divisionFilter} onValueChange={setDivisionFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder={language === 'id' ? 'Semua Divisi' : 'All Divisions'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{language === 'id' ? 'Semua Divisi' : 'All Divisions'}</SelectItem>
                {divisions?.map((div) => (
                  <SelectItem key={div.id} value={div.id}>
                    {div.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          )}
        </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-primary">
          <CardContent className="pt-4">
            <p className="text-sm text-primary font-medium">
              Total Budget {selectedYear || activePeriod?.year || ''}
            </p>
            <p className="text-2xl font-bold text-primary mt-1">
              {formatCurrency(filteredTotalAllocated)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-muted-foreground">
              {language === 'id' ? 'Jumlah Budget' : 'Budget Count'}
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">{totalBudgets}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-muted-foreground">
              {language === 'id' ? 'Dalam Pengajuan' : 'Pending Requests'}
            </p>
            <p className="text-2xl font-bold text-warning mt-1">{formatCurrency(filteredTotalPending)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {language === 'id'
                ? `Terpakai ${idr(filteredTotalUsed)}${filteredTotalApprovedUnpaid > 0 ? ` (${idr(filteredTotalApprovedUnpaid)} belum dibayar)` : ''}`
                : `Used ${idr(filteredTotalUsed)}${filteredTotalApprovedUnpaid > 0 ? ` (${idr(filteredTotalApprovedUnpaid)} unpaid)` : ''}`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm text-muted-foreground">
              {language === 'id' ? 'Sisa Tersedia' : 'Available'}
            </p>
            <p className={`text-2xl font-bold mt-1 ${filteredTotalAvailable < 0 ? 'text-destructive' : 'text-success'}`}>
              {formatCurrency(filteredTotalAvailable)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {language === 'id' ? 'Alokasi − Terpakai − Dalam Pengajuan' : 'Allocated − Used − Pending'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Card><CardHeader><CardTitle>Rincian Pagu dan Pengajuan Berjalan</CardTitle></CardHeader><CardContent>
        {reportDetails.isLoading ? <p>Memuat rincian…</p> : reportDetails.error ? <p role="alert">Gagal memuat laporan: {reportDetails.error.message}</p> :
          <BudgetBreakdownTable rows={filteredBudgets.map(b=>({id:b.id,division:b.divisions?.name || '-',category:b.cost_categories?.name || '-',breakdown:lineInfo(b)}))}/>}
      </CardContent></Card>

      <Tabs defaultValue="list" className="space-y-4">
        <TabsList>
          <TabsTrigger value="list">
            {language === 'id' ? 'Daftar Budget' : 'Budget List'}
          </TabsTrigger>
          <TabsTrigger value="division" className="text-primary">
            Per Divisi
          </TabsTrigger>
        </TabsList>

        {/* Table View */}
        <TabsContent value="list">
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{language === 'id' ? 'Divisi' : 'Division'}</TableHead>
                  <TableHead>{language === 'id' ? 'Kategori' : 'Category'}</TableHead>
                  <TableHead className="text-right">{language === 'id' ? 'Alokasi' : 'Allocated'}</TableHead>
                  <TableHead className="text-right">{language === 'id' ? 'Terpakai' : 'Used'}</TableHead>
                  <TableHead className="text-right">{language === 'id' ? 'Dalam Pengajuan' : 'Pending'}</TableHead>
                  <TableHead className="text-right">{language === 'id' ? 'Sisa Tersedia' : 'Available'}</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">{language === 'id' ? 'Aksi' : 'Action'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedBudgets.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      {language === 'id' ? 'Belum ada data budget' : 'No budget data yet'}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedBudgets.map((budget) => {
                    return (
                      <TableRow key={budget.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="font-mono text-xs">
                              {budget.divisions?.code}
                            </Badge>
                            <span>{budget.divisions?.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>{budget.cost_categories?.name}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(budget.allocated_amount)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {renderUsedCell(budget)}
                        </TableCell>
                        <TableCell className="text-right">
                          {renderPendingCell(budget)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {renderAvailableCell(budget)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary" className="text-xs">
                            {language === 'id' ? 'Aktif' : 'Active'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {isSuperAdmin ? (
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(budget)}
                              title={language === 'id' ? 'Edit' : 'Edit'}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteClick(budget)}
                              title={language === 'id' ? 'Hapus' : 'Delete'}
                              disabled={budget.used_amount > 0}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            <TablePagination
              currentPage={currentPage}
              totalItems={filteredBudgets.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </TabsContent>

        {/* Per Division View */}
        <TabsContent value="division">
          <div className="space-y-4">
            {Object.entries(groupedBudgets).map(([divisionName, data]) => (
              <div key={divisionName} className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="p-4 border-b border-border bg-muted/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Building2 className="h-5 w-5 text-primary" />
                      <h3 className="font-semibold text-foreground">{divisionName}</h3>
                      <Badge variant="outline">{data.budgets.length} {language === 'id' ? 'kategori' : 'categories'}</Badge>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold">{formatCurrency(data.total)}</p>
                      <p className="text-xs text-muted-foreground">
                        {language === 'id' ? 'Terpakai' : 'Used'} {formatCurrency(data.used)}
                        {' · '}
                        {language === 'id' ? 'Dalam Pengajuan' : 'Pending'} {formatCurrency(data.budgets.reduce((s, b) => s + lineInfo(b).pending, 0))}
                        {' · '}
                        {language === 'id' ? 'Sisa Tersedia' : 'Available'} {formatCurrency(data.budgets.reduce((s, b) => s + lineInfo(b).available, 0))}
                      </p>
                    </div>
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{language === 'id' ? 'Kategori' : 'Category'}</TableHead>
                      <TableHead className="text-right">{language === 'id' ? 'Alokasi' : 'Allocated'}</TableHead>
                      <TableHead className="text-right">{language === 'id' ? 'Terpakai' : 'Used'}</TableHead>
                      <TableHead className="text-right">{language === 'id' ? 'Dalam Pengajuan' : 'Pending'}</TableHead>
                      <TableHead className="text-right">{language === 'id' ? 'Sisa Tersedia' : 'Available'}</TableHead>
                      <TableHead className="text-right">{language === 'id' ? 'Aksi' : 'Action'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.budgets.map((budget) => {
                      return (
                        <TableRow key={budget.id}>
                          <TableCell>{budget.cost_categories?.name}</TableCell>
                          <TableCell className="text-right">{formatCurrency(budget.allocated_amount)}</TableCell>
                          <TableCell className="text-right">{renderUsedCell(budget)}</TableCell>
                          <TableCell className="text-right">{renderPendingCell(budget)}</TableCell>
                          <TableCell className="text-right">{renderAvailableCell(budget)}</TableCell>
                          <TableCell className="text-right">
                            {isSuperAdmin ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEdit(budget)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteClick(budget)}
                                disabled={budget.used_amount > 0}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                            ) : (
                              <span className="text-muted-foreground text-sm">-</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ))}
            {Object.keys(groupedBudgets).length === 0 && (
              <div className="bg-card rounded-xl border border-border p-12 text-center">
                <Calculator className="h-16 w-16 text-muted-foreground/40 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  {language === 'id' ? 'Belum Ada Data Budget' : 'No Budget Data Yet'}
                </h3>
                <p className="text-muted-foreground mb-4">
                  {language === 'id' 
                    ? 'Mulai dengan menambahkan alokasi anggaran.'
                    : 'Start by adding budget allocations.'
                  }
                </p>
                {isSuperAdmin && (
                  <Button onClick={openCreateDialog} className="gap-2">
                    <Plus className="h-4 w-4" />
                    {language === 'id' ? 'Buat Budget' : 'Create Budget'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {language === 'id' ? 'Buat Budget Baru' : 'Create New Budget'}
            </DialogTitle>
            <DialogDescription>
              {language === 'id' 
                ? 'Atur anggaran untuk divisi dan kategori'
                : 'Set budget for division and category'
              }
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{language === 'id' ? 'Tahun' : 'Year'}</Label>
              <Select 
                value={formPeriodId || activePeriod?.id || ""} 
                onValueChange={handleFormPeriodChange}
              >
                <SelectTrigger className="border-primary">
                  <SelectValue placeholder={language === 'id' ? 'Pilih tahun' : 'Select year'} />
                </SelectTrigger>
                <SelectContent>
                  {periods?.map((period) => (
                    <SelectItem key={period.id} value={period.id}>
                      {period.year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{language === 'id' ? 'Divisi' : 'Division'}</Label>
              <Select value={formDivisionId} onValueChange={handleFormDivisionChange}>
                <SelectTrigger>
                  <SelectValue placeholder={language === 'id' ? 'Pilih divisi' : 'Select division'} />
                </SelectTrigger>
                <SelectContent>
                  {divisions?.map((div) => (
                    <SelectItem key={div.id} value={div.id}>
                      {div.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{language === 'id' ? 'Kategori' : 'Category'}</Label>
              <Select value={formCategoryId} onValueChange={setFormCategoryId} disabled={!formDivisionId}>
                <SelectTrigger>
                  <SelectValue placeholder={
                    !formDivisionId
                      ? (language === 'id' ? 'Pilih divisi dulu' : 'Select division first')
                      : (language === 'id' ? 'Pilih kategori' : 'Select category')
                  } />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.options.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formDivisionId && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  {categoryOptions.filtered ? (
                    <p>
                      {language === 'id'
                        ? 'Menampilkan kategori yang pernah dipakai divisi ini.'
                        : 'Showing categories this division has used before.'}
                      {categoryOptions.hiddenCount > 0 && (
                        <>
                          {' '}
                          <button type="button" className="text-primary underline underline-offset-2"
                            onClick={() => setShowAllCategories(true)}>
                            {language === 'id'
                              ? `Tampilkan semua kategori (+${categoryOptions.hiddenCount})`
                              : `Show all categories (+${categoryOptions.hiddenCount})`}
                          </button>
                        </>
                      )}
                    </p>
                  ) : showAllCategories ? (
                    <p>
                      {language === 'id' ? 'Menampilkan semua kategori.' : 'Showing all categories.'}{' '}
                      <button type="button" className="text-primary underline underline-offset-2"
                        onClick={() => { setShowAllCategories(false); setFormCategoryId(""); }}>
                        {language === 'id' ? 'Hanya kategori divisi ini' : 'Only this division\'s categories'}
                      </button>
                    </p>
                  ) : null}
                  {categoryOptions.alreadyBudgeted > 0 && (
                    <p>
                      {language === 'id'
                        ? `${categoryOptions.alreadyBudgeted} kategori sudah punya budget di tahun ini (ubah lewat tombol edit di tabel).`
                        : `${categoryOptions.alreadyBudgeted} categories already have a budget this year (edit them from the table).`}
                    </p>
                  )}
                  {categoryOptions.options.length === 0 && (
                    <p className="text-amber-600">
                      {language === 'id'
                        ? 'Semua kategori untuk divisi ini sudah punya budget di tahun ini.'
                        : 'All categories for this division already have a budget this year.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Total Budget (Rp)</Label>
              <Input
                type="number"
                placeholder="0"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={formStatus} onValueChange={setFormStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
              {language === 'id' ? 'Batal' : 'Cancel'}
            </Button>
            <Button
              onClick={handleCreate}
              disabled={createBudget.isPending || !formDivisionId || !formCategoryId || !formAmount}
            >
              {language === 'id' ? 'Simpan' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{language === 'id' ? 'Edit Alokasi Anggaran' : 'Edit Budget Allocation'}</DialogTitle>
            <DialogDescription>
              {selectedBudget && (
                <>
                  {selectedBudget.divisions?.name} - {selectedBudget.cost_categories?.name}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>{language === 'id' ? 'Jumlah Alokasi (IDR)' : 'Allocation Amount (IDR)'}</Label>
              <Input
                type="number"
                placeholder="100000000"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
              />
            </div>
            {selectedBudget && selectedBudget.used_amount > 0 && (
              <p className="text-sm text-warning">
                {language === 'id' 
                  ? `Perhatian: Sudah terpakai ${formatCurrency(selectedBudget.used_amount)}`
                  : `Warning: Already used ${formatCurrency(selectedBudget.used_amount)}`
                }
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              {t('action.cancel')}
            </Button>
            <Button onClick={handleUpdate} disabled={updateBudget.isPending || !formAmount}>
              {t('action.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === 'id' ? 'Hapus Alokasi Anggaran?' : 'Delete Budget Allocation?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selectedBudget && (
                <>
                  {language === 'id' 
                    ? `Anda akan menghapus alokasi anggaran untuk ${selectedBudget.divisions?.name} - ${selectedBudget.cost_categories?.name}. Tindakan ini tidak dapat dibatalkan.`
                    : `You are about to delete budget allocation for ${selectedBudget.divisions?.name} - ${selectedBudget.cost_categories?.name}. This action cannot be undone.`
                  }
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('action.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {language === 'id' ? 'Hapus' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default BudgetPlanning;
