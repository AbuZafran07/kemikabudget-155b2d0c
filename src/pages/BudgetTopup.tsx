import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Plus, Trash2, Pencil, Check, X, Eye, TrendingUp, Printer, Upload, FileText, Send, FileCheck2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useBudgetTopup, openTopupDocument, TOPUP_DOC_ACCEPT, type TopupRow, type TopupStatus, type TopupDocType, type TopupDocument } from "@/hooks/useBudgetTopup";
import { openTopupLetter } from "@/lib/generateTopupLetter";
import { useToast } from "@/hooks/use-toast";
import logoKemika from "@/assets/logo-kemika.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TablePagination } from "@/components/common/TablePagination";

const rp = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(n) || 0);
const STATUS: Record<TopupStatus, { label: string; variant: "secondary" | "outline" | "default" | "destructive" }> = {
  draft: { label: "Draft", variant: "secondary" },
  submitted: { label: "Menunggu Persetujuan", variant: "outline" },
  approved: { label: "Disetujui", variant: "default" },
  rejected: { label: "Ditolak", variant: "destructive" },
};
type Line = { division_budget_id: string; amount: string; notes: string };
const emptyLine = (): Line => ({ division_budget_id: "", amount: "", notes: "" });
type FcLine = { month_start: string; amount: string; notes: string };
const monthLabel = (m: string) => new Date(m + "T00:00:00").toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const monthsBetween = (start?: string, end?: string) => {
  if (!start || !end) return [] as string[];
  const out: string[] = []; const s = new Date(start + "T00:00:00"); const e = new Date(end + "T00:00:00");
  for (let d = new Date(s.getFullYear(), s.getMonth(), 1); d <= e && out.length < 36; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
  return out;
};
const toDataUrl = async (src: string) => {
  try { const b = await (await fetch(src)).blob();
    return await new Promise<string>((res) => { const r = new FileReader(); r.onloadend = () => res(String(r.result)); r.readAsDataURL(b); });
  } catch { return undefined; }
};
const fileSize = (n?: number | null) => !n ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;

export default function BudgetTopup() {
  const { user, profile, role } = useAuth();
  const isSuperAdmin = role === "super_admin";
  const canCreate = isSuperAdmin || role === "admin";
  const { list, save, remove, approve, reject, submitDraft, uploadDoc, deleteDoc } = useBudgetTopup();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const status = params.get("status") ?? "all";
  const page = Number(params.get("page") ?? 1);
  const size = Number(params.get("size") ?? 10);
  const setParam = (k: string, v: string, resetPage = true) => {
    const n = new URLSearchParams(params); if (v && v !== "all") n.set(k, v); else n.delete(k);
    if (resetPage) n.delete("page"); setParams(n, { replace: true });
  };

  const { data: period } = useQuery({
    queryKey: ["budget_periods", "active"],
    queryFn: async () => (await supabase.from("budget_periods").select("id,name,year,start_date,end_date").eq("is_active", true).maybeSingle()).data,
  });
  const { data: divisions = [] } = useQuery({
    queryKey: ["divisions", "active"], enabled: isSuperAdmin,
    queryFn: async () => (await supabase.from("divisions").select("id,code,name").eq("is_active", true).order("code")).data ?? [],
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TopupRow | null>(null);
  const [divisionId, setDivisionId] = useState("");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [ref, setRef] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [fc, setFc] = useState<FcLine[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = useMemo(() => (list.data ?? []).find((r) => r.id === detailId) ?? null, [list.data, detailId]);
  const setDetail = (r: TopupRow | null) => setDetailId(r?.id ?? null);
  const [printing, setPrinting] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState<TopupRow | null>(null);
  const [delDoc, setDelDoc] = useState<TopupDocument | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadType, setUploadType] = useState<TopupDocType>("signed_letter");
  const [rejecting, setRejecting] = useState<TopupRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approving, setApproving] = useState<TopupRow | null>(null);
  const [approveNote, setApproveNote] = useState("");
  const [deleting, setDeleting] = useState<TopupRow | null>(null);

  const formDivision = divisionId || profile?.division_id || "";
  const { data: budgets = [] } = useQuery({
    queryKey: ["division_budgets", "topup", formDivision, period?.id],
    enabled: open && !!formDivision && !!period?.id,
    queryFn: async () => (await supabase.from("division_budgets")
      .select("id, allocated_amount, used_amount, cost_categories(code,name)")
      .eq("division_id", formDivision).eq("period_id", period!.id)).data ?? [],
  });

  // Dana yang sedang diajukan per pos (Pengajuan Dana menunggu persetujuan + CA belum direalisasi),
  // sama dengan kolom "Dalam Pengajuan" di Rencana Anggaran — agar "sisa" di sini sinkron.
  const { data: commitments } = useQuery({
    queryKey: ["budget_line_commitments", "topup", open || !!detail],
    enabled: open || !!detail,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_budget_line_commitments", { p_period_id: null });
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.budget_id, Number(r.pending_amount) || 0]));
    },
  });
  const pendingOf = (budgetId: string) => commitments?.get(budgetId) ?? 0;
  const availableOf = (b: { id: string; allocated_amount: number; used_amount: number }) =>
    Number(b.allocated_amount) - Number(b.used_amount) - pendingOf(b.id);

  const openForm = (r?: TopupRow) => {
    setEditing(r ?? null);
    setDivisionId(r?.division_id ?? (isSuperAdmin ? "" : profile?.division_id ?? ""));
    setTitle(r?.title ?? ""); setReason(r?.reason ?? ""); setRef(r?.reference_number ?? "");
    setLines(r?.budget_topup_items?.length ? r.budget_topup_items.map((i) => ({ division_budget_id: i.division_budget_id, amount: String(i.amount), notes: i.notes ?? "" })) : [emptyLine()]);
    setFc((r?.budget_topup_forecasts ?? []).slice().sort((a, b) => a.month_start.localeCompare(b.month_start))
      .map((f) => ({ month_start: f.month_start, amount: String(f.amount), notes: f.notes ?? "" })));
    setOpen(true);
  };

  const filled = lines.filter((l) => l.division_budget_id || l.amount || l.notes);
  const total = filled.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const ids = filled.map((l) => l.division_budget_id);
  const linesValid = filled.length > 0 && filled.every((l) => l.division_budget_id && Number(l.amount) > 0) && new Set(ids).size === ids.length;
  const headerValid = !!formDivision && !!period?.id && title.trim().length > 0 && reason.trim().length >= 10;
  const formPeriod = editing?.budget_periods ?? period;
  const thisMonth = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; })();
  const monthOptions = monthsBetween(formPeriod?.start_date, formPeriod?.end_date);
  const fcFilled = fc.filter((f) => f.month_start && f.amount !== "");
  const fcMonths = fcFilled.map((f) => f.month_start);
  const fcValid = fc.every((f) => (!f.month_start && !f.amount && !f.notes) || (f.month_start && Number(f.amount) >= 0 && f.amount !== "")) && new Set(fcMonths).size === fcMonths.length;
  const fcTotal = fcFilled.reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const addFcMonth = () => {
    const used = new Set(fc.map((f) => f.month_start));
    const next = monthOptions.find((m) => m >= thisMonth && !used.has(m)) ?? monthOptions.find((m) => !used.has(m)) ?? "";
    setFc((x) => [...x, { month_start: next, amount: "", notes: "" }]);
  };
  const editingLetter = editing?.budget_topup_documents?.find((d) => d.doc_type === "signed_letter");

  const submit = async (doSubmit: boolean) => {
    const r = await save.mutateAsync({
      id: editing?.id, division_id: formDivision, period_id: editing?.period_id ?? period!.id,
      title, reason, reference_number: ref, submit: doSubmit,
      items: filled.filter((l) => l.division_budget_id && Number(l.amount) > 0).map((l) => ({ division_budget_id: l.division_budget_id, amount: Number(l.amount), notes: l.notes.trim() || undefined })),
      forecasts: fcFilled.map((f) => ({ month_start: f.month_start, amount: Number(f.amount), notes: f.notes.trim() || undefined })),
    });
    setOpen(false);
    if (!r.submitted) setDetailId(r.id);
  };

  const { data: requesterName } = useQuery({
    queryKey: ["profiles", "name", detail?.requester_id], enabled: !!detail?.requester_id,
    queryFn: async () => (await supabase.from("profiles").select("full_name").eq("id", detail!.requester_id).maybeSingle()).data?.full_name ?? "",
  });
  const printLetter = async (r: TopupRow) => {
    setPrinting(true);
    try {
      const { data: div } = await supabase.from("divisions").select("name,code").eq("id", r.division_id).maybeSingle();
      const ok = openTopupLetter({
        topup_number: r.topup_number, created_at: r.created_at, title: r.title, reason: r.reason, reference_number: r.reference_number,
        division_name: div?.name ?? r.divisions?.name ?? "", division_code: div?.code ?? r.divisions?.code ?? "",
        period_name: r.budget_periods?.name ?? "", requester_name: requesterName ?? "",
        items: (r.budget_topup_items ?? []).map((i) => ({
          category: i.division_budgets?.cost_categories?.name ?? "-",
          allocated: Number(r.status === "draft" ? i.division_budgets?.allocated_amount : i.allocated_before ?? i.division_budgets?.allocated_amount) || 0,
          used: Number(r.status === "draft" ? i.division_budgets?.used_amount : i.used_before ?? i.division_budgets?.used_amount) || 0,
          pending: r.status === "draft" ? pendingOf(i.division_budget_id) : 0,
          amount: Number(i.amount), notes: i.notes,
        })),
        forecasts: (r.budget_topup_forecasts ?? []).slice().sort((a, b) => a.month_start.localeCompare(b.month_start)),
        forecast_files: (r.budget_topup_documents ?? []).filter((d) => d.doc_type === "forecast").map((d) => d.file_name),
      }, await toDataUrl(logoKemika));
      if (!ok) toast({ title: "Pop-up diblokir", description: "Izinkan pop-up untuk aplikasi ini lalu coba lagi.", variant: "destructive" });
    } finally { setPrinting(false); }
  };
  const viewDoc = async (d: TopupDocument) => {
    try { await openTopupDocument(d.file_path); }
    catch (e) { toast({ title: "Gagal membuka file", description: e instanceof Error ? e.message : undefined, variant: "destructive" }); }
  };
  const pickFile = (t: TopupDocType) => { setUploadType(t); if (fileRef.current) { fileRef.current.accept = TOPUP_DOC_ACCEPT[t]; fileRef.current.value = ""; fileRef.current.click(); } };

  const rows = useMemo(() => (list.data ?? []).filter((r) =>
    (status === "all" || r.status === status) &&
    [r.topup_number, r.title, r.reason, r.divisions?.code].join(" ").toLowerCase().includes(search.toLowerCase())), [list.data, status, search]);
  const paged = rows.slice((page - 1) * size, page * size);
  const pending = (list.data ?? []).filter((r) => r.status === "submitted").length;

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><TrendingUp className="h-6 w-6" /> Permohonan Top Up Anggaran</h1>
          <p className="text-sm text-muted-foreground">Kepala Divisi mengajukan penambahan pagu per pos; Super Admin menyetujui.{period ? ` Periode: ${period.name}` : ""}</p>
        </div>
        {canCreate && <Button onClick={() => openForm()} className="gap-1"><Plus className="h-4 w-4" /> Permohonan Baru</Button>}
      </div>
      {isSuperAdmin && pending > 0 && <p className="text-sm font-medium text-warning">{pending} permohonan menunggu persetujuan Anda.</p>}

      <Card><CardContent className="pt-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Cari nomor, perihal, divisi…" value={search} onChange={(e) => setParam("q", e.target.value)} className="max-w-xs" />
          <Select value={status} onValueChange={(v) => setParam("status", v)}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Status</SelectItem>
              {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>No. Permohonan</TableHead><TableHead>Tanggal</TableHead><TableHead>Divisi</TableHead>
              <TableHead>Perihal</TableHead><TableHead className="text-right">Total Top Up</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Aksi</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {list.isLoading ? <TableRow><TableCell colSpan={7} className="text-center">Memuat…</TableCell></TableRow>
              : paged.length === 0 ? <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Belum ada permohonan</TableCell></TableRow>
              : paged.map((r) => {
                const mine = r.requester_id === user?.id || isSuperAdmin;
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono whitespace-nowrap">{r.topup_number}</TableCell>
                    <TableCell className="whitespace-nowrap">{new Date(r.created_at).toLocaleDateString("id-ID")}</TableCell>
                    <TableCell>{r.divisions?.code}</TableCell>
                    <TableCell className="min-w-[200px]">{r.title}<div className="text-xs text-muted-foreground">{r.budget_topup_items?.length ?? 0} pos</div></TableCell>
                    <TableCell className="text-right whitespace-nowrap">{rp(r.total_amount)}</TableCell>
                    <TableCell><Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge></TableCell>
                    <TableCell className="text-right whitespace-nowrap space-x-1">
                      <Button size="icon" variant="ghost" title="Lihat" onClick={() => setDetail(r)}><Eye className="h-4 w-4" /></Button>
                      {r.status === "draft" && mine && <>
                        <Button size="icon" variant="ghost" title="Edit" onClick={() => openForm(r)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" title="Hapus" onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </>}
                      {r.status === "submitted" && isSuperAdmin && <>
                        <Button size="sm" variant="outline" className="gap-1" onClick={() => { setRejectReason(""); setRejecting(r); }}><X className="h-4 w-4" /> Tolak</Button>
                        <Button size="sm" className="gap-1" onClick={() => { setApproveNote(""); setApproving(r); }}><Check className="h-4 w-4" /> Setujui</Button>
                      </>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <TablePagination currentPage={page} totalItems={rows.length} pageSize={size}
          onPageChange={(p) => setParam("page", String(p), false)} onPageSizeChange={(s) => setParam("size", String(s))} />
      </CardContent></Card>

      {/* Form */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? `Edit ${editing.topup_number}` : "Permohonan Top Up Baru"}</DialogTitle>
            <DialogDescription>Isi alasan penambahan dan pos anggaran yang perlu ditambah.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            {isSuperAdmin && !editing && (
              <div><Label>Divisi</Label>
                <Select value={divisionId} onValueChange={(v) => { setDivisionId(v); setLines([emptyLine()]); }}>
                  <SelectTrigger><SelectValue placeholder="Pilih divisi" /></SelectTrigger>
                  <SelectContent>{divisions.map((d: any) => <SelectItem key={d.id} value={d.id}>{d.code} — {d.name}</SelectItem>)}</SelectContent>
                </Select></div>
            )}
            <div><Label>Perihal</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mis. Tambahan pagu operasional proyek X" /></div>
            <div><Label>Alasan & Latar Belakang</Label><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Jelaskan kenapa pos habis dan untuk apa dana tambahan (min. 10 karakter)" />
              {reason.length > 0 && reason.trim().length < 10 && <p className="text-xs text-destructive mt-1">Alasan minimal 10 karakter.</p>}</div>
            <div><Label>No. Memo / Referensi (opsional)</Label><Input value={ref} onChange={(e) => setRef(e.target.value)} /></div>

            <div className="space-y-2">
              <Label>Rincian Pos Anggaran</Label>
              {lines.map((l, i) => {
                const b: any = budgets.find((x: any) => x.id === l.division_budget_id);
                return (
                  <div key={i} className="rounded-md border p-2 space-y-2">
                    <div className="flex gap-2">
                      <Select value={l.division_budget_id} onValueChange={(v) => setLines((ls) => ls.map((x, j) => j === i ? { ...x, division_budget_id: v } : x))}>
                        <SelectTrigger className="flex-1"><SelectValue placeholder={formDivision ? "Pilih pos" : "Pilih divisi dulu"} /></SelectTrigger>
                        <SelectContent>{budgets.map((x: any) => <SelectItem key={x.id} value={x.id}>{x.cost_categories?.name} — sisa tersedia {rp(availableOf(x))}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button size="icon" variant="ghost" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    {b && (() => {
                      const avail = availableOf(b);
                      const add = Number(l.amount) || 0;
                      return (
                        <div className="text-xs text-muted-foreground space-y-0.5">
                          <p>
                            Pagu {rp(b.allocated_amount)} · Terpakai {rp(b.used_amount)} · Dalam Pengajuan {rp(pendingOf(b.id))} ·{" "}
                            <span className={avail < 0 ? "text-destructive font-medium" : "font-medium text-foreground"}>Sisa Tersedia {rp(avail)}</span>
                          </p>
                          {avail < 0 && add < -avail && (
                            <p className="text-destructive">
                              Kekurangan {rp(-avail - add)} agar semua pengajuan yang sedang berjalan tertutup.{" "}
                              <button type="button" className="underline" onClick={() => setLines((ls) => ls.map((x, j) => j === i ? { ...x, amount: String(Math.ceil(-avail)) } : x))}>
                                Isi {rp(-avail)}
                              </button>
                            </p>
                          )}
                          {add > 0 && (
                            <p className="font-medium text-foreground">Pagu baru {rp(Number(b.allocated_amount) + add)} · Sisa tersedia setelah top up {rp(avail + add)}</p>
                          )}
                        </div>
                      );
                    })()}
                    <div className="grid gap-2 sm:grid-cols-[200px_1fr]">
                      <Input type="number" min={1} placeholder="Nominal tambahan" value={l.amount} onChange={(e) => setLines((ls) => ls.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} />
                      <Input placeholder="Keterangan kebutuhan pos ini" value={l.notes} onChange={(e) => setLines((ls) => ls.map((x, j) => j === i ? { ...x, notes: e.target.value } : x))} />
                    </div>
                  </div>
                );
              })}
              <Button variant="outline" size="sm" className="gap-1" onClick={() => setLines((ls) => [...ls, emptyLine()])}><Plus className="h-4 w-4" /> Tambah Pos</Button>
              {new Set(ids).size !== ids.length && <p className="text-xs text-destructive">Pos yang sama dipilih lebih dari sekali.</p>}
              <p className="text-right font-semibold">Total Top Up: {rp(total)}</p>
            </div>

            <div className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><Label>Lampiran Forecast Penggunaan Dana (opsional)</Label>
                  <p className="text-xs text-muted-foreground">Rencana pemakaian dana top up per bulan. Ikut tercetak sebagai lampiran surat. File forecast (Excel/PDF) bisa diunggah setelah draft disimpan.</p></div>
                <Button type="button" variant="outline" size="sm" className="gap-1" disabled={monthOptions.length === 0 || fc.length >= monthOptions.length} onClick={addFcMonth}><Plus className="h-4 w-4" /> Tambah Bulan</Button>
              </div>
              {fc.map((f, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[170px_170px_1fr_auto]">
                  <Select value={f.month_start} onValueChange={(v) => setFc((x) => x.map((y, j) => j === i ? { ...y, month_start: v } : y))}>
                    <SelectTrigger><SelectValue placeholder="Bulan" /></SelectTrigger>
                    <SelectContent>{monthOptions.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input type="number" min={0} placeholder="Rencana (Rp)" value={f.amount} onChange={(e) => setFc((x) => x.map((y, j) => j === i ? { ...y, amount: e.target.value } : y))} />
                  <Input placeholder="Keterangan kegiatan" value={f.notes} onChange={(e) => setFc((x) => x.map((y, j) => j === i ? { ...y, notes: e.target.value } : y))} />
                  <Button size="icon" variant="ghost" onClick={() => setFc((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              {new Set(fcMonths).size !== fcMonths.length && <p className="text-xs text-destructive">Bulan yang sama dipilih lebih dari sekali.</p>}
              {fc.length > 0 && <p className="text-right text-sm">Total forecast: <b>{rp(fcTotal)}</b>
                {fcTotal !== total && total > 0 && <span className="text-xs text-muted-foreground"> (berbeda dengan total top up {rp(total)})</span>}</p>}
            </div>

            {editingLetter ? (
              <p className="flex items-start gap-2 rounded-md bg-warning/10 p-2 text-xs"><AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
                Draft ini sudah punya surat bertanda tangan. Jika perihal, alasan, pos, nominal, atau forecast diubah, surat harus dicetak ulang, ditandatangani, dan diunggah ulang sebelum bisa diajukan.</p>
            ) : (
              <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">Alur: <b>Simpan Draft</b> → <b>Cetak Surat A4</b> → tanda tangan Pemohon, HRGA Manager, FAT Manager &amp; Direktur Utama → <b>Unggah surat bertanda tangan</b> → <b>Ajukan</b>.</p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={save.isPending || !headerValid || !fcValid} onClick={() => submit(false)}>Simpan Draft</Button>
            {editingLetter && <Button disabled={save.isPending || !headerValid || !linesValid || !fcValid} onClick={() => submit(true)}>Simpan & Ajukan</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {detail && <>
            <DialogHeader><DialogTitle>{detail.topup_number}</DialogTitle>
              <DialogDescription>{detail.divisions?.code} · {new Date(detail.created_at).toLocaleString("id-ID")}</DialogDescription></DialogHeader>
            <div className="space-y-2 text-sm">
              <Badge variant={STATUS[detail.status].variant}>{STATUS[detail.status].label}</Badge>
              <p><b>Perihal:</b> {detail.title}</p>
              <p className="whitespace-pre-wrap"><b>Alasan:</b> {detail.reason}</p>
              {detail.reference_number && <p><b>Referensi:</b> {detail.reference_number}</p>}
              <Table><TableHeader><TableRow><TableHead>Pos</TableHead><TableHead className="text-right">Pagu saat diajukan</TableHead><TableHead className="text-right">Sisa tersedia saat ini</TableHead><TableHead className="text-right">Tambahan</TableHead><TableHead>Keterangan</TableHead></TableRow></TableHeader>
                <TableBody>{detail.budget_topup_items?.map((i) => (
                  <TableRow key={i.id}><TableCell>{i.division_budgets?.cost_categories?.name}</TableCell>
                    <TableCell className="text-right">{i.allocated_before != null ? rp(i.allocated_before) : "-"}</TableCell>
                    <TableCell className="text-right">{i.division_budgets ? (() => {
                      const avail = Number(i.division_budgets.allocated_amount) - Number(i.division_budgets.used_amount) - pendingOf(i.division_budget_id);
                      return <span className={avail < 0 ? "text-destructive" : ""}>{rp(avail)}</span>;
                    })() : "-"}</TableCell>
                    <TableCell className="text-right">{rp(i.amount)}</TableCell><TableCell>{i.notes}</TableCell></TableRow>))}</TableBody></Table>
              <p className="text-right font-semibold">Total: {rp(detail.total_amount)}</p>
              {detail.approval_note && <p><b>Catatan persetujuan:</b> {detail.approval_note}</p>}
              {detail.rejection_reason && <p className="text-destructive"><b>Alasan ditolak:</b> {detail.rejection_reason}</p>}

              {(detail.budget_topup_forecasts?.length ?? 0) > 0 && <>
                <p className="pt-2 font-semibold">Lampiran Forecast Penggunaan Dana</p>
                <Table><TableHeader><TableRow><TableHead>Bulan</TableHead><TableHead className="text-right">Rencana</TableHead><TableHead>Keterangan</TableHead></TableRow></TableHeader>
                  <TableBody>{detail.budget_topup_forecasts!.slice().sort((a, b) => a.month_start.localeCompare(b.month_start)).map((f) => (
                    <TableRow key={f.id}><TableCell>{monthLabel(f.month_start)}</TableCell><TableCell className="text-right">{rp(f.amount)}</TableCell><TableCell>{f.notes}</TableCell></TableRow>))}
                    <TableRow><TableCell className="font-semibold">Total</TableCell><TableCell className="text-right font-semibold">{rp(detail.budget_topup_forecasts!.reduce((s, f) => s + Number(f.amount), 0))}</TableCell><TableCell /></TableRow>
                  </TableBody></Table>
              </>}

              {(() => {
                const canEditDocs = detail.status === "draft" && (detail.requester_id === user?.id || isSuperAdmin);
                const letter = detail.budget_topup_documents?.find((d) => d.doc_type === "signed_letter") ?? null;
                const fcFiles = detail.budget_topup_documents?.filter((d) => d.doc_type === "forecast") ?? [];
                const busy = uploadDoc.isPending || deleteDoc.isPending;
                return (
                  <div className="space-y-3 rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">Dokumen Permohonan</p>
                      <Button size="sm" variant="outline" className="gap-1" disabled={printing} onClick={() => printLetter(detail)}><Printer className="h-4 w-4" /> Cetak Surat A4</Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/50 p-2">
                      <div className="flex items-center gap-2">
                        {letter ? <FileCheck2 className="h-4 w-4 text-success" /> : <AlertTriangle className="h-4 w-4 text-warning" />}
                        <div>
                          <p className="font-medium">Surat bertanda tangan {letter ? "" : <span className="text-xs font-normal text-destructive">(wajib sebelum diajukan)</span>}</p>
                          {letter ? <button type="button" className="text-xs text-primary underline" onClick={() => viewDoc(letter)}>{letter.file_name}</button>
                            : <p className="text-xs text-muted-foreground">Belum diunggah. PDF atau foto/scan, maks. 10 MB.</p>}
                        </div>
                      </div>
                      {canEditDocs && <div className="flex gap-1">
                        <Button size="sm" variant={letter ? "outline" : "default"} className="gap-1" disabled={busy} onClick={() => pickFile("signed_letter")}><Upload className="h-4 w-4" /> {letter ? "Ganti" : "Unggah"}</Button>
                        {letter && <Button size="icon" variant="ghost" disabled={busy} onClick={() => setDelDoc(letter)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                      </div>}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">File forecast pendukung</p>
                        {canEditDocs && <Button size="sm" variant="outline" className="gap-1" disabled={busy} onClick={() => pickFile("forecast")}><Upload className="h-4 w-4" /> Unggah File</Button>}
                      </div>
                      {fcFiles.length === 0 ? <p className="text-xs text-muted-foreground">Tidak ada file. (Excel, CSV, PDF, atau gambar, maks. 10 MB)</p>
                        : fcFiles.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2 text-xs">
                            <button type="button" className="flex items-center gap-1 text-primary underline" onClick={() => viewDoc(d)}><FileText className="h-3.5 w-3.5" /> {d.file_name}</button>
                            <span className="flex items-center gap-1 text-muted-foreground">{fileSize(d.file_size)}
                              {canEditDocs && <Button size="icon" variant="ghost" className="h-6 w-6" disabled={busy} onClick={() => setDelDoc(d)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>}</span>
                          </div>))}
                    </div>

                    {canEditDocs && (
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-2">
                        {!letter && <p className="mr-auto text-xs text-muted-foreground">Cetak surat, minta tanda tangan, lalu unggah agar bisa diajukan.</p>}
                        <Button size="sm" variant="outline" className="gap-1" onClick={() => { setDetailId(null); openForm(detail); }}><Pencil className="h-4 w-4" /> Edit</Button>
                        <Button size="sm" className="gap-1" disabled={!letter || submitDraft.isPending} onClick={() => setConfirmSubmit(detail)}><Send className="h-4 w-4" /> Ajukan</Button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <input ref={fileRef} type="file" className="hidden" onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file || !detail) return;
              const letter = detail.budget_topup_documents?.find((d) => d.doc_type === "signed_letter") ?? null;
              await uploadDoc.mutateAsync({ topupId: detail.id, type: uploadType, file, replace: uploadType === "signed_letter" ? letter : null }).catch(() => undefined);
            }} />
          </>}
        </DialogContent>
      </Dialog>

      <Dialog open={!!approving} onOpenChange={(o) => !o && setApproving(null)}>
        <DialogContent><DialogHeader><DialogTitle>Setujui {approving?.topup_number}?</DialogTitle>
          <DialogDescription>Pagu {approving?.budget_topup_items?.length} pos akan bertambah total {rp(approving?.total_amount ?? 0)}.</DialogDescription></DialogHeader>
          <Textarea placeholder="Catatan persetujuan (opsional)" value={approveNote} onChange={(e) => setApproveNote(e.target.value)} />
          <DialogFooter><Button disabled={approve.isPending} onClick={async () => { await approve.mutateAsync({ id: approving!.id, note: approveNote }); setApproving(null); }}>Setujui</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent><DialogHeader><DialogTitle>Tolak {rejecting?.topup_number}?</DialogTitle></DialogHeader>
          <Textarea placeholder="Alasan penolakan (wajib, min. 5 karakter)" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          <DialogFooter><Button variant="destructive" disabled={reject.isPending || rejectReason.trim().length < 5} onClick={async () => { await reject.mutateAsync({ id: rejecting!.id, reason: rejectReason }); setRejecting(null); }}>Tolak</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmSubmit} onOpenChange={(o) => !o && setConfirmSubmit(null)}>
        <DialogContent><DialogHeader><DialogTitle>Ajukan {confirmSubmit?.topup_number}?</DialogTitle>
          <DialogDescription>Permohonan top up {rp(confirmSubmit?.total_amount ?? 0)} beserta surat bertanda tangan akan dikirim ke Super Admin. Setelah diajukan, isi dan dokumen tidak bisa diubah.</DialogDescription></DialogHeader>
          <DialogFooter><Button disabled={submitDraft.isPending} onClick={async () => { await submitDraft.mutateAsync(confirmSubmit!.id).catch(() => undefined); setConfirmSubmit(null); }}>Ajukan</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!delDoc} onOpenChange={(o) => !o && setDelDoc(null)}>
        <DialogContent><DialogHeader><DialogTitle>Hapus dokumen?</DialogTitle>
          <DialogDescription>{delDoc?.file_name}</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="destructive" disabled={deleteDoc.isPending} onClick={async () => { await deleteDoc.mutateAsync(delDoc!).catch(() => undefined); setDelDoc(null); }}>Hapus</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent><DialogHeader><DialogTitle>Hapus draft {deleting?.topup_number}?</DialogTitle></DialogHeader>
          <DialogFooter><Button variant="destructive" disabled={remove.isPending} onClick={async () => { await remove.mutateAsync(deleting!.id); setDeleting(null); }}>Hapus</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
