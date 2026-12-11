import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { AlertTriangle, CheckCircle, Clock, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useApprovals, type ApprovalRequest } from "@/hooks/useApprovals";
import { useAuditLog } from "@/hooks/useAuditLog";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TablePagination } from "@/components/common/TablePagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { lineAlert, runSequential, type BulkResult } from "@/lib/bulk-actions";

const rp = (n: number) => "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(n || 0));
const fmt = (iso: string | null) => (iso ? format(new Date(iso), "d MMM yyyy", { locale: localeId }) : "-");

type BulkMode = "approve" | "reject";

const ControlCenter = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { role } = useAuth();
  const canAct = role === "super_admin";
  const { approvals = [], isLoading: approvalsLoading } = useApprovals();
  const { logRequestEvent } = useAuditLog();

  // ---------- Pos anggaran (periode aktif) ----------
  const { data: lines = [], isLoading: linesLoading } = useQuery({
    queryKey: ["control-center-lines"],
    queryFn: async () => {
      const { data: period } = await supabase.from("budget_periods").select("id").eq("is_active", true).maybeSingle();
      if (!period) return [];
      const [b, c] = await Promise.all([
        supabase.from("division_budgets")
          .select("id, allocated_amount, used_amount, divisions(code, name), cost_categories(name)")
          .eq("period_id", period.id),
        supabase.rpc("get_budget_line_commitments", { p_period_id: period.id }),
      ]);
      if (b.error) throw b.error;
      if (c.error) throw c.error;
      const cm = new Map((c.data ?? []).map((r) => [r.budget_id, r]));
      return (b.data ?? []).map((row) => {
        const x = cm.get(row.id);
        const pending = Number(x?.pending_amount) || 0;
        const held = Number(x?.held_amount) || 0;
        const allocated = Number(row.allocated_amount) || 0;
        const used = Number(row.used_amount) || 0;
        const available = allocated - used - pending;
        const div = row.divisions as unknown as { code: string; name: string } | null;
        const cat = row.cost_categories as unknown as { name: string } | null;
        return { id: row.id, division: div?.code ?? "-", category: cat?.name ?? "-", allocated, used, pending, held, available,
                 alert: lineAlert(allocated, available) };
      });
    },
    refetchInterval: 60_000,
  });
  const alertLines = lines.filter((l) => l.alert !== "ok").sort((a, b) => a.available - b.available);

  // ---------- Laporan CA ----------
  const { data: caWatch = [], isLoading: caLoading } = useQuery({
    queryKey: ["control-center-ca-watch"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_ca_report_watchlist", { p_within_days: 3 });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 60_000,
  });
  const overdueCa = caWatch.filter((c) => c.days_left < 0);

  // ---------- Antrian menggantung ----------
  const [minDays, setMinDays] = useState(7);
  const queue = useMemo(
    () => approvals.filter((a) => (a.type === "request" || a.type === "cash_advance") && (a.daysPending ?? 0) >= minDays),
    [approvals, minDays],
  );
  const stale14 = approvals.filter((a) => (a.type === "request" || a.type === "cash_advance") && (a.daysPending ?? 0) >= 14);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectedItems = queue.filter((a) => selected.has(`${a.type}:${a.id}`));
  const toggle = (a: ApprovalRequest) => setSelected((s) => {
    const k = `${a.type}:${a.id}`; const n = new Set(s);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });
  const [pg, setPg] = useState({ queue: { page: 1, size: 10 }, lines: { page: 1, size: 10 }, ca: { page: 1, size: 10 } });
  type PgKey = keyof typeof pg;
  const slice = <T,>(rows: T[], k: PgKey) => {
    const maxPage = Math.max(1, Math.ceil(rows.length / pg[k].size));
    const page = Math.min(pg[k].page, maxPage);
    return rows.slice((page - 1) * pg[k].size, page * pg[k].size);
  };
  const pager = (k: PgKey, total: number) => total > 0 ? (
    <div className="border-t px-2">
      <TablePagination currentPage={Math.min(pg[k].page, Math.max(1, Math.ceil(total / pg[k].size)))} totalItems={total} pageSize={pg[k].size}
        onPageChange={(page) => setPg((o) => ({ ...o, [k]: { ...o[k], page } }))}
        onPageSizeChange={(size) => setPg((o) => ({ ...o, [k]: { page: 1, size } }))} />
    </div>
  ) : null;
  const allChecked = queue.length > 0 && queue.every((a) => selected.has(`${a.type}:${a.id}`));

  const [bulkMode, setBulkMode] = useState<BulkMode | null>(null);
  const [reason, setReason] = useState("");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<BulkResult<ApprovalRequest>[] | null>(null);

  const runBulk = async () => {
    if (!bulkMode) return;
    setRunning(true); setProgress(0); setResults(null);
    const res = await runSequential(selectedItems, async (a) => {
      if (a.type === "cash_advance") {
        const { data, error } = bulkMode === "approve"
          ? await supabase.rpc("approve_cash_advance", { p_ca_id: a.id, p_note: "Disetujui massal (Pusat Kendali)" })
          : await supabase.rpc("reject_cash_advance", { p_ca_id: a.id, p_reason: reason.trim() });
        if (error) throw error;
        const r = data as { success?: boolean; error?: string };
        if (r && r.success === false) throw new Error(r.error || "Gagal");
      } else {
        const { data, error } = bulkMode === "approve"
          ? await supabase.rpc("approve_request", { p_request_id: a.id, p_approval_note: "Disetujui massal (Pusat Kendali)", p_approved_amount: null })
          : await supabase.rpc("reject_request", { p_request_id: a.id, p_rejection_reason: reason.trim() });
        if (error) throw error;
        const r = data as { success?: boolean; error?: string };
        if (r && r.success === false) throw new Error(r.error || "Gagal");
        logRequestEvent(bulkMode === "approve" ? "approved" : "rejected", a.id, a.request_number, bulkMode === "reject" ? reason.trim() : undefined);
      }
    }, (d) => setProgress(d));
    setResults(res);
    setRunning(false);
    setSelected(new Set());
    ["approvals", "requests", "cash-advances", "division_budgets", "dashboard-kpis", "control-center-lines", "budget_line_commitments"]
      .forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    const ok = res.filter((r) => r.ok).length;
    toast({ title: `${ok} dari ${res.length} berhasil ${bulkMode === "approve" ? "disetujui" : "ditolak"}`,
            variant: ok === res.length ? "default" : "destructive" });
  };

  const closeBulk = () => { if (!running) { setBulkMode(null); setReason(""); setResults(null); } };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><ShieldAlert className="h-6 w-6" /> Pusat Kendali Anggaran</h1>
        <p className="text-muted-foreground mt-1">Hal-hal yang perlu diputuskan hari ini: pos kritis, laporan CA, dan pengajuan yang menggantung.</p>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Pos minus</p>
          <p className="text-2xl font-bold text-destructive">{lines.filter((l) => l.alert === "minus").length}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Pos hampir habis (&lt;10%)</p>
          <p className="text-2xl font-bold text-warning">{lines.filter((l) => l.alert === "critical").length}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Laporan CA terlambat</p>
          <p className="text-2xl font-bold text-destructive">{overdueCa.length}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Pengajuan menggantung ≥ 14 hari</p>
          <p className="text-2xl font-bold">{stale14.length}</p>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue">Pengajuan menggantung</TabsTrigger>
          <TabsTrigger value="lines">Pos kritis</TabsTrigger>
          <TabsTrigger value="ca">Laporan CA</TabsTrigger>
        </TabsList>

        <TabsContent value="queue" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base">Pengajuan Dana & Cash Advance yang menunggu persetujuan</CardTitle>
                <CardDescription>
                  Dana yang diajukan "dipesan" dari pos sampai disetujui atau ditolak. Menolak pengajuan yang tidak jadi akan mengembalikan dana ke pos.
                </CardDescription>
              </div>
              <div className="flex items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Menunggu minimal (hari)</Label>
                  <Input type="number" min={0} className="w-28" value={minDays} onChange={(e) => { setMinDays(Math.max(0, Number(e.target.value) || 0)); setPg((o) => ({ ...o, queue: { ...o.queue, page: 1 } })); }} />
                </div>
                {canAct && (
                  <>
                    <Button variant="outline" className="gap-1" disabled={selectedItems.length === 0} onClick={() => setBulkMode("reject")}>
                      <XCircle className="h-4 w-4" /> Tolak ({selectedItems.length})
                    </Button>
                    <Button className="gap-1" disabled={selectedItems.length === 0} onClick={() => setBulkMode("approve")}>
                      <CheckCircle className="h-4 w-4" /> Setujui ({selectedItems.length})
                    </Button>
                  </>
                )}
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canAct && (
                      <TableHead className="w-10">
                        <Checkbox checked={allChecked} onCheckedChange={(v) =>
                          setSelected(v ? new Set(queue.map((a) => `${a.type}:${a.id}`)) : new Set())} />
                      </TableHead>
                    )}
                    <TableHead>Nomor</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Pemohon</TableHead>
                    <TableHead>Divisi</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                    <TableHead>Diajukan</TableHead>
                    <TableHead className="text-right">Menunggu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {approvalsLoading ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin inline" /></TableCell></TableRow>
                  ) : queue.length === 0 ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Tidak ada pengajuan yang menunggu selama {minDays} hari atau lebih.</TableCell></TableRow>
                  ) : slice(queue, "queue").map((a) => (
                    <TableRow key={`${a.type}:${a.id}`}>
                      {canAct && <TableCell><Checkbox checked={selected.has(`${a.type}:${a.id}`)} onCheckedChange={() => toggle(a)} /></TableCell>}
                      <TableCell className="font-mono text-xs">
                        <button type="button" className="text-primary hover:underline"
                          onClick={() => navigate(a.type === "cash_advance" ? `/cash-advance/${a.id}` : `/requests?view=${a.id}`)}>
                          {a.request_number}
                        </button>
                      </TableCell>
                      <TableCell><Badge variant="outline">{a.type === "cash_advance" ? "CA" : "Pengajuan Dana"}</Badge></TableCell>
                      <TableCell>{a.profiles?.full_name ?? "-"}</TableCell>
                      <TableCell>{a.divisions?.code ?? "-"}</TableCell>
                      <TableCell className="max-w-xs truncate">{a.description}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{rp(a.amount)}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmt(a.submitted_at ?? a.created_at)}</TableCell>
                      <TableCell className={`text-right whitespace-nowrap ${(a.daysPending ?? 0) >= 14 ? "text-destructive font-medium" : ""}`}>
                        {a.daysPending} hari
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {pager("queue", queue.length)}
          </Card>
          {!canAct && <p className="text-xs text-muted-foreground">Persetujuan dan penolakan massal hanya untuk Super Admin.</p>}
        </TabsContent>

        <TabsContent value="lines">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pos anggaran minus atau hampir habis (periode aktif)</CardTitle>
              <CardDescription>Sisa tersedia = Alokasi − Terpakai − Dalam Pengajuan. Tindak lanjut: Transfer Anggaran, tolak pengajuan yang tidak jadi, atau buka dana yang ditahan.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Divisi</TableHead>
                    <TableHead>Pos</TableHead>
                    <TableHead className="text-right">Alokasi</TableHead>
                    <TableHead className="text-right">Terpakai</TableHead>
                    <TableHead className="text-right">Dalam Pengajuan</TableHead>
                    <TableHead className="text-right">Sisa Tersedia</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linesLoading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin inline" /></TableCell></TableRow>
                  ) : alertLines.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Semua pos aman.</TableCell></TableRow>
                  ) : slice(alertLines, "lines").map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.division}</TableCell>
                      <TableCell>{l.category}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{rp(l.allocated)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{rp(l.used)}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{rp(l.pending)}</TableCell>
                      <TableCell className={`text-right whitespace-nowrap font-medium ${l.available < 0 ? "text-destructive" : "text-warning"}`}>
                        {rp(l.available)}
                        {l.held > 0 && <div className="text-xs text-muted-foreground font-normal">{rp(l.held)} ditahan</div>}
                      </TableCell>
                      <TableCell>
                        {l.alert === "minus"
                          ? <Badge variant="destructive">Minus</Badge>
                          : <Badge variant="outline" className="border-warning text-warning">Hampir habis</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {pager("lines", alertLines.length)}
          </Card>
        </TabsContent>

        <TabsContent value="ca">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Laporan realisasi CA terlambat atau jatuh tempo ≤ 3 hari</CardTitle>
              <CardDescription>Karyawan dengan laporan terlambat tidak dapat mengajukan CA baru. Pengingat otomatis sudah dikirim ke masing-masing.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nomor CA</TableHead>
                    <TableHead>Pemohon</TableHead>
                    <TableHead>Divisi</TableHead>
                    <TableHead className="text-right">Nilai CA</TableHead>
                    <TableHead>Kegiatan selesai</TableHead>
                    <TableHead>Batas laporan</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {caLoading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8"><Loader2 className="h-5 w-5 animate-spin inline" /></TableCell></TableRow>
                  ) : caWatch.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Tidak ada laporan yang terlambat atau segera jatuh tempo.</TableCell></TableRow>
                  ) : slice(caWatch, "ca").map((c) => (
                    <TableRow key={c.ca_id}>
                      <TableCell className="font-mono text-xs">
                        <button type="button" className="text-primary hover:underline" onClick={() => navigate(`/cash-advance/${c.ca_id}`)}>{c.ca_number}</button>
                      </TableCell>
                      <TableCell>{c.requester_name ?? "-"}</TableCell>
                      <TableCell>{c.division_code ?? "-"}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{rp(Number(c.total_amount))}</TableCell>
                      <TableCell>{fmt(c.activity_end_date)}</TableCell>
                      <TableCell>{fmt(c.settlement_due_date)}</TableCell>
                      <TableCell className="text-right">
                        {c.days_left < 0
                          ? <Badge variant="destructive">Terlambat {-c.days_left} hari</Badge>
                          : <Badge variant="outline" className="gap-1"><Clock className="h-3 w-3" />{c.days_left === 0 ? "Hari ini" : `${c.days_left} hari lagi`}</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
            {pager("ca", caWatch.length)}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!bulkMode} onOpenChange={(o) => !o && closeBulk()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{bulkMode === "approve" ? "Setujui" : "Tolak"} {selectedItems.length || results?.length || 0} pengajuan</DialogTitle>
            <DialogDescription>
              {bulkMode === "approve"
                ? "Setiap pengajuan diproses satu per satu dengan pengecekan dana yang sama seperti persetujuan biasa. Yang dananya tidak cukup akan gagal dan dilaporkan."
                : "Semua pengajuan terpilih akan ditolak dengan alasan yang sama. Dana yang dipesan kembali ke pos, dan pemohon mendapat notifikasi."}
            </DialogDescription>
          </DialogHeader>
          {results ? (
            <div className="max-h-72 overflow-y-auto space-y-1 text-sm">
              {results.map((r) => (
                <div key={`${r.item.type}:${r.item.id}`} className="flex items-start gap-2">
                  {r.ok ? <CheckCircle className="h-4 w-4 text-success mt-0.5" /> : <AlertTriangle className="h-4 w-4 text-destructive mt-0.5" />}
                  <span><span className="font-mono">{r.item.request_number}</span>{r.ok ? " — berhasil" : ` — gagal: ${r.error}`}</span>
                </div>
              ))}
            </div>
          ) : bulkMode === "reject" ? (
            <div className="space-y-2">
              <Label>Alasan penolakan (wajib, dikirim ke pemohon)</Label>
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="mis. Pengajuan tidak ditindaklanjuti lebih dari 14 hari. Silakan ajukan ulang bila masih diperlukan." />
            </div>
          ) : null}
          {running && <p className="text-sm text-muted-foreground">Memproses {progress} dari {selectedItems.length}…</p>}
          <DialogFooter>
            {results ? (
              <Button onClick={closeBulk}>Tutup</Button>
            ) : (
              <>
                <Button variant="outline" onClick={closeBulk} disabled={running}>Batal</Button>
                <Button onClick={runBulk} variant={bulkMode === "reject" ? "destructive" : "default"}
                  disabled={running || selectedItems.length === 0 || (bulkMode === "reject" && reason.trim().length < 5)}>
                  {running && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {bulkMode === "approve" ? "Setujui semua" : "Tolak semua"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ControlCenter;
