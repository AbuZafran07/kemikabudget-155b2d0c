import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Plus, Trash2, Pencil, Check, X, Eye, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useBudgetTopup, type TopupRow, type TopupStatus } from "@/hooks/useBudgetTopup";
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

export default function BudgetTopup() {
  const { user, profile, role } = useAuth();
  const isSuperAdmin = role === "super_admin";
  const canCreate = isSuperAdmin || role === "admin";
  const { list, save, remove, approve, reject } = useBudgetTopup();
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
    queryFn: async () => (await supabase.from("budget_periods").select("id,name,year").eq("is_active", true).maybeSingle()).data,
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
  const [detail, setDetail] = useState<TopupRow | null>(null);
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
    setOpen(true);
  };

  const filled = lines.filter((l) => l.division_budget_id || l.amount || l.notes);
  const total = filled.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const ids = filled.map((l) => l.division_budget_id);
  const linesValid = filled.length > 0 && filled.every((l) => l.division_budget_id && Number(l.amount) > 0) && new Set(ids).size === ids.length;
  const headerValid = !!formDivision && !!period?.id && title.trim().length > 0 && reason.trim().length >= 10;

  const submit = async (doSubmit: boolean) => {
    await save.mutateAsync({
      id: editing?.id, division_id: formDivision, period_id: editing?.period_id ?? period!.id,
      title, reason, reference_number: ref, submit: doSubmit,
      items: filled.filter((l) => l.division_budget_id && Number(l.amount) > 0).map((l) => ({ division_budget_id: l.division_budget_id, amount: Number(l.amount), notes: l.notes.trim() || undefined })),
    });
    setOpen(false);
  };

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
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={save.isPending || !headerValid} onClick={() => submit(false)}>Simpan Draft</Button>
            <Button disabled={save.isPending || !headerValid || !linesValid} onClick={() => submit(true)}>Simpan & Ajukan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl">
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
            </div>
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

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent><DialogHeader><DialogTitle>Hapus draft {deleting?.topup_number}?</DialogTitle></DialogHeader>
          <DialogFooter><Button variant="destructive" disabled={remove.isPending} onClick={async () => { await remove.mutateAsync(deleting!.id); setDeleting(null); }}>Hapus</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
