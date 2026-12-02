import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Copy, Loader2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const rp = (n: number) => "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));

interface CountAmount { count: number; amount: number }
interface Checklist {
  period: { id: string; name: string; year: number; is_active: boolean; is_closed: boolean };
  requests_pending: CountAmount;
  requests_approved_unpaid: CountAmount;
  ca_pending: CountAmount;
  ca_unsettled: CountAmount;
  medical_in_progress: CountAmount;
  lines: { count: number; allocated: number; used: number; minus: number };
}
type RpcResult = { success?: boolean; error?: string; [k: string]: unknown };

const CheckRow = ({ ok, warn, label, detail, action }: { ok: boolean; warn?: boolean; label: string; detail: string; action?: React.ReactNode }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 border-b last:border-0">
    <div className="flex items-start gap-3">
      {ok ? <CheckCircle2 className="h-5 w-5 text-success mt-0.5" />
        : warn ? <AlertTriangle className="h-5 w-5 text-warning mt-0.5" /> : <XCircle className="h-5 w-5 text-destructive mt-0.5" />}
      <div>
        <p className="font-medium text-sm">{label}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
    {action}
  </div>
);

const YearEnd = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { role } = useAuth();
  const isSuperAdmin = role === "super_admin";

  const { data: periods = [] } = useQuery({
    queryKey: ["year-end-periods"],
    queryFn: async () => {
      const { data, error } = await supabase.from("budget_periods").select("id, name, year, is_active, is_closed").order("year", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const active = periods.find((p) => p.is_active);
  const [fromId, setFromId] = useState<string>();
  const [toId, setToId] = useState<string>();
  useEffect(() => {
    if (!fromId && active) setFromId(active.id);
    if (!toId && active) {
      const next = periods.find((p) => p.year === active.year + 1 && !p.is_closed);
      if (next) setToId(next.id);
    }
  }, [active, periods, fromId, toId]);
  const from = periods.find((p) => p.id === fromId);
  const to = periods.find((p) => p.id === toId);

  const { data: check, isLoading: checkLoading } = useQuery({
    queryKey: ["year-end-checklist", fromId],
    enabled: !!fromId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_year_end_checklist", { p_period_id: fromId as string });
      if (error) throw error;
      return data as unknown as Checklist;
    },
  });
  const { data: toCheck } = useQuery({
    queryKey: ["year-end-checklist", toId],
    enabled: !!toId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_year_end_checklist", { p_period_id: toId as string });
      if (error) throw error;
      return data as unknown as Checklist;
    },
  });

  // ----- salin rencana -----
  const [basis, setBasis] = useState<"allocated" | "used">("allocated");
  const [pct, setPct] = useState("0");
  const [overwrite, setOverwrite] = useState(false);
  const copy = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("copy_budget_plan", {
        p_from_period: fromId as string, p_to_period: toId as string, p_basis: basis,
        p_adjust_pct: Number(pct) || 0, p_division_id: null, p_overwrite: overwrite,
      });
      if (error) throw error;
      const r = data as RpcResult;
      if (r.success === false) throw new Error(r.error || "Gagal menyalin");
      return r;
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["year-end-checklist"] });
      qc.invalidateQueries({ queryKey: ["division_budgets"] });
      toast({ title: "Rencana anggaran disalin", description: `${r.created} pos baru, ${r.updated} diperbarui, ${r.skipped} dilewati (sudah ada).` });
    },
    onError: (e: Error) => toast({ title: "Gagal menyalin", description: e.message, variant: "destructive" }),
  });

  // ----- pindah periode -----
  const [closeOld, setCloseOld] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const switchPeriod = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("switch_active_period", { p_new_period: toId as string, p_close_old: closeOld });
      if (error) throw error;
      const r = data as RpcResult;
      if (r.success === false) throw new Error(r.error || "Gagal mengganti periode");
      return r;
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast({ title: `Periode aktif sekarang ${to?.name}`, description: "Semua pengajuan baru memakai periode ini." });
    },
    onError: (e: Error) => toast({ title: "Gagal mengganti periode", description: e.message, variant: "destructive" }),
  });

  const blockers = useMemo(() => {
    if (!check) return 0;
    return check.requests_pending.count + check.ca_pending.count + check.requests_approved_unpaid.count;
  }, [check]);
  const earlySwitch = to ? new Date().getFullYear() < to.year : false;

  return (
    <div className="p-6 space-y-6 animate-fade-in max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><CalendarCheck className="h-6 w-6" /> Tutup Tahun Anggaran</h1>
        <p className="text-muted-foreground mt-1">Langkah terpandu pindah dari tahun anggaran lama ke tahun baru.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">1. Pilih periode</CardTitle></CardHeader>
        <CardContent className="flex flex-col md:flex-row md:items-end gap-3">
          <div className="space-y-1 flex-1">
            <Label>Periode lama</Label>
            <Select value={fromId} onValueChange={setFromId}>
              <SelectTrigger><SelectValue placeholder="Pilih" /></SelectTrigger>
              <SelectContent>{periods.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.is_active ? " (aktif)" : ""}{p.is_closed ? " (ditutup)" : ""}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <ArrowRight className="hidden md:block h-5 w-5 mb-2 text-muted-foreground" />
          <div className="space-y-1 flex-1">
            <Label>Periode baru</Label>
            <Select value={toId} onValueChange={setToId}>
              <SelectTrigger><SelectValue placeholder="Pilih" /></SelectTrigger>
              <SelectContent>
                {periods.filter((p) => p.id !== fromId && !p.is_closed).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!periods.some((p) => active && p.year === active.year + 1) && (
            <Button variant="outline" onClick={() => navigate("/budget-periods")}>Buat periode baru</Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Daftar cek {from?.name}</CardTitle>
          <CardDescription>Bereskan yang merah sebelum pindah periode, agar tidak ada transaksi yang menggantung di tahun lama.</CardDescription>
        </CardHeader>
        <CardContent>
          {checkLoading || !check ? (
            <div className="py-6 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></div>
          ) : (
            <>
              <CheckRow ok={check.requests_pending.count === 0} label="Pengajuan Dana menunggu persetujuan"
                detail={`${check.requests_pending.count} pengajuan · ${rp(check.requests_pending.amount)}`}
                action={check.requests_pending.count > 0 && <Button size="sm" variant="outline" onClick={() => navigate("/control-center")}>Proses di Pusat Kendali</Button>} />
              <CheckRow ok={check.requests_approved_unpaid.count === 0} label="Pengajuan Dana disetujui, belum dibayar"
                detail={`${check.requests_approved_unpaid.count} pengajuan · ${rp(check.requests_approved_unpaid.amount)}`}
                action={check.requests_approved_unpaid.count > 0 && <Button size="sm" variant="outline" onClick={() => navigate("/payment-queue")}>Antrian Pembayaran</Button>} />
              <CheckRow ok={check.ca_pending.count === 0} label="Cash Advance belum disetujui / belum dibayar"
                detail={`${check.ca_pending.count} CA · ${rp(check.ca_pending.amount)}`}
                action={check.ca_pending.count > 0 && <Button size="sm" variant="outline" onClick={() => navigate("/cash-advance")}>Lihat CA</Button>} />
              <CheckRow ok={check.ca_unsettled.count === 0} warn label="Cash Advance sudah dibayar, belum direalisasi"
                detail={`${check.ca_unsettled.count} CA · ${rp(check.ca_unsettled.amount)} — realisasi tetap dicatat ke pos tahun lama`}
                action={check.ca_unsettled.count > 0 && <Button size="sm" variant="outline" onClick={() => navigate("/control-center")}>Lihat laporan CA</Button>} />
              <CheckRow ok={check.medical_in_progress.count === 0} warn label="Klaim medical masih diproses"
                detail={`${check.medical_in_progress.count} klaim · ${rp(check.medical_in_progress.amount)}`} />
              <CheckRow ok={check.lines.minus === 0} warn label="Pos anggaran minus"
                detail={`${check.lines.minus} dari ${check.lines.count} pos · alokasi ${rp(check.lines.allocated)}, terpakai ${rp(check.lines.used)}`} />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">3. Salin rencana anggaran ke {to?.name ?? "periode baru"}</CardTitle>
          <CardDescription>
            Membuat pos {to?.name ?? "baru"} dari pos {from?.name ?? "lama"} (divisi × kategori). Nominal bisa disesuaikan setelahnya di Rencana Anggaran.
            {toCheck && ` Saat ini ${to?.name} sudah punya ${toCheck.lines.count} pos (${rp(toCheck.lines.allocated)}).`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1">
              <Label>Dasar nominal</Label>
              <Select value={basis} onValueChange={(v) => setBasis(v as typeof basis)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="allocated">Plafon tahun lama</SelectItem>
                  <SelectItem value="used">Realisasi terpakai tahun lama</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Penyesuaian (%)</Label>
              <Input type="number" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="mis. 10 atau -5" />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label>Timpa pos yang sudah ada</Label>
                <p className="text-xs text-muted-foreground">Mati = pos yang sudah diisi tidak diubah</p>
              </div>
              <Switch checked={overwrite} onCheckedChange={setOverwrite} />
            </div>
          </div>
          {isSuperAdmin ? (
            <Button className="gap-2" disabled={!fromId || !toId || fromId === toId || copy.isPending} onClick={() => copy.mutate()}>
              {copy.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />} Salin rencana anggaran
            </Button>
          ) : <p className="text-xs text-muted-foreground">Hanya Super Admin yang dapat menyalin rencana.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">4. Pindahkan periode aktif ke {to?.name ?? "periode baru"}</CardTitle>
          <CardDescription>
            Setelah dipindah, pengajuan baru (Pengajuan Dana, CA, transfer) memakai pos {to?.name ?? "baru"}. Lakukan pada awal tahun.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {earlySwitch && (
            <div className="rounded-md border border-warning/50 bg-warning/10 p-3 text-sm">
              Sekarang masih tahun {new Date().getFullYear()}. Sebaiknya pindah periode pada 1 Januari {to?.year}.
            </div>
          )}
          {blockers > 0 && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              Masih ada {blockers} pengajuan / CA yang belum selesai di {from?.name}. Bereskan dulu di langkah 2.
            </div>
          )}
          <div className="flex items-center justify-between rounded-lg border p-3 max-w-xl">
            <div>
              <Label>Tandai {from?.name ?? "periode lama"} ditutup</Label>
              <p className="text-xs text-muted-foreground">Periode ditutup tidak bisa dipakai untuk pengajuan dan tidak bisa diubah rencananya.</p>
            </div>
            <Switch checked={closeOld} onCheckedChange={setCloseOld} />
          </div>
          {isSuperAdmin ? (
            <Button variant={blockers > 0 || earlySwitch ? "outline" : "default"} className="gap-2"
              disabled={!toId || !to || to.is_active || switchPeriod.isPending} onClick={() => setConfirmSwitch(true)}>
              {switchPeriod.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Aktifkan {to?.name ?? "periode baru"}
            </Button>
          ) : <p className="text-xs text-muted-foreground">Hanya Super Admin yang dapat memindahkan periode aktif.</p>}
          {to?.is_active && <Badge>Periode aktif saat ini: {to.name}</Badge>}
        </CardContent>
      </Card>

      <AlertDialog open={confirmSwitch} onOpenChange={setConfirmSwitch}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aktifkan {to?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {from?.name} akan dinonaktifkan{closeOld ? " dan ditutup" : ""}. Semua pengajuan baru akan memakai pos {to?.name}.
              {blockers > 0 ? ` Masih ada ${blockers} transaksi yang belum selesai di ${from?.name}.` : ""}
              {earlySwitch ? ` Sekarang belum masuk tahun ${to?.year}.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={() => switchPeriod.mutate()}>Ya, aktifkan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default YearEnd;
