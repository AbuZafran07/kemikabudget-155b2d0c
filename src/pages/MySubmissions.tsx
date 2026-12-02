import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { AlertTriangle, Check, Copy, Download, FileText, Inbox, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCaPolicySettings } from "@/hooks/useCaPolicy";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildSubmissionItems, itemsForMonth, summarize, TYPE_LABEL,
  type CashAdvanceRow, type MedicalRow, type RequestRow, type SubmissionItem, type SubmissionType,
} from "@/lib/my-submissions";
import { buildMySubmissionsPDF, monthLabel } from "@/lib/generateMySubmissionsPDF";
import { jakartaToday, diffDays } from "@/lib/ca-policy";

const rp = (n: number) => "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(n || 0));
const fmtDate = (iso: string | null) => (iso ? format(new Date(iso), "d MMM yyyy", { locale: localeId }) : "");

const GROUP_BADGE: Record<SubmissionItem["group"], "secondary" | "default" | "outline" | "destructive"> = {
  draft: "secondary", in_progress: "outline", done: "default", rejected: "destructive",
};

const Timeline = ({ item }: { item: SubmissionItem }) => {
  if (item.steps.length === 0) return <p className="text-xs text-muted-foreground">Belum diajukan (draft)</p>;
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs">
      {item.steps.map((s, i) => (
        <li key={`${s.label}-${i}`} className="flex items-center gap-1">
          <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${
            s.state === "done" ? "bg-primary text-primary-foreground border-primary"
              : s.state === "rejected" ? "bg-destructive text-destructive-foreground border-destructive"
              : s.state === "current" ? "border-primary text-primary" : "text-muted-foreground"}`}>
            {s.state === "done" ? <Check className="h-3 w-3" /> : s.state === "rejected" ? <X className="h-3 w-3" /> : i + 1}
          </span>
          <span className={s.state === "todo" ? "text-muted-foreground" : "font-medium"}>{s.label}</span>
          {s.at && <span className="text-muted-foreground">({fmtDate(s.at)})</span>}
          {i < item.steps.length - 1 && <span className="mx-1 h-px w-4 bg-border" />}
        </li>
      ))}
    </ol>
  );
};

const MySubmissions = () => {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { data: policy } = useCaPolicySettings();
  const [type, setType] = useState<"all" | SubmissionType>("all");
  const [group, setGroup] = useState<"active" | "all" | "done" | "rejected">("active");
  const [search, setSearch] = useState("");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const { data, isLoading } = useQuery({
    queryKey: ["my-submissions", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const uid = user!.id;
      const [r, c, m] = await Promise.all([
        supabase.from("requests").select("id, request_number, description, amount, approved_amount, status, created_at, submitted_at, approved_at, rejected_at, paid_at, settled_at, rejection_reason")
          .eq("requester_id", uid).order("created_at", { ascending: false }).limit(500),
        supabase.from("cash_advances").select("id, ca_number, purpose, total_amount, status, created_at, submitted_at, approved_at, rejected_at, paid_at, settled_at, rejection_reason, activity_end_date")
          .eq("requester_id", uid).order("created_at", { ascending: false }).limit(500),
        supabase.from("medical_claims").select("id, claim_number, patient_name, claim_amount, approved_amount, status, created_at, submitted_at, reviewed_hrga_at, reviewed_finance_at, approved_at, rejected_at, paid_at, closed_at, rejection_reason")
          .eq("employee_id", uid).order("created_at", { ascending: false }).limit(500),
      ]);
      if (r.error) throw r.error;
      if (c.error) throw c.error;
      if (m.error) throw m.error;
      return { requests: (r.data ?? []) as RequestRow[], cas: (c.data ?? []) as CashAdvanceRow[], medical: (m.data ?? []) as MedicalRow[] };
    },
    refetchInterval: 60_000,
  });

  const items = useMemo(
    () => (data ? buildSubmissionItems(data.requests, data.cas, data.medical, { settlementDueDays: policy?.settlement_due_days ?? 7 }) : []),
    [data, policy?.settlement_due_days],
  );
  const summary = useMemo(() => summarize(items), [items]);
  const today = jakartaToday();
  const dueReports = items.filter((i) => i.settlementDue).sort((a, b) => (a.settlementDue! < b.settlementDue! ? -1 : 1));

  const filtered = items.filter((i) =>
    (type === "all" || i.type === type) &&
    (group === "all" || (group === "active" ? i.group === "in_progress" || i.group === "draft" : i.group === group)) &&
    (!search || `${i.number} ${i.title}`.toLowerCase().includes(search.toLowerCase())));

  const months = useMemo(() => {
    const set = new Set(items.filter((i) => i.group !== "draft").map((i) => i.createdAt.slice(0, 7)));
    set.add(new Date().toISOString().slice(0, 7));
    return [...set].sort().reverse();
  }, [items]);

  const downloadMonthly = () => {
    const doc = buildMySubmissionsPDF({ name: profile?.full_name ?? "", ym: month, items: itemsForMonth(items, month) });
    doc.save(`Ringkasan-Pengajuan-${month}.pdf`);
  };

  const resubmit = (i: SubmissionItem) => {
    if (i.type === "request") navigate(`/requests?duplicate=${i.id}`);
    else if (i.type === "cash_advance") navigate(`/cash-advance/new?from=${i.id}`);
    else navigate("/medical-reimbursement/new");
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pengajuan Saya</h1>
          <p className="text-muted-foreground mt-1">Semua Pengajuan Dana, Cash Advance, dan Klaim Medical Anda beserta posisinya.</p>
        </div>
        <div className="flex gap-2">
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" className="gap-2" onClick={downloadMonthly} disabled={isLoading}>
            <Download className="h-4 w-4" /> Ringkasan PDF
          </Button>
        </div>
      </div>

      {dueReports.length > 0 && (
        <div className="rounded-lg border border-warning/50 bg-warning/10 p-4 space-y-2">
          <p className="font-medium flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning" /> Laporan realisasi Cash Advance yang harus dibuat</p>
          {dueReports.map((i) => {
            const left = diffDays(i.settlementDue!, today);
            return (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-mono">{i.number}</span> — batas {fmtDate(`${i.settlementDue}T00:00:00`)}{" "}
                  <span className={left < 0 ? "text-destructive font-medium" : left <= 3 ? "text-warning font-medium" : "text-muted-foreground"}>
                    ({left < 0 ? `terlambat ${-left} hari` : left === 0 ? "hari ini" : `${left} hari lagi`})
                  </span>
                </span>
                <Button size="sm" onClick={() => navigate(`/cash-advance/${i.id}/settlement/new`)}>Buat laporan realisasi</Button>
              </div>
            );
          })}
          {dueReports.some((i) => diffDays(i.settlementDue!, today) < 0) && (
            <p className="text-xs text-muted-foreground">Selama ada laporan yang terlambat, Cash Advance baru tidak dapat diajukan.</p>
          )}
        </div>
      )}

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Menunggu persetujuan</p>
          <p className="font-semibold">{summary.waitingApprovalCount} · {rp(summary.waitingApprovalAmount)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Disetujui, menunggu pembayaran</p>
          <p className="font-semibold">{summary.approvedUnpaidCount} · {rp(summary.approvedUnpaidAmount)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Dibayar bulan ini</p>
          <p className="font-semibold">{rp(summary.paidThisMonthAmount)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Laporan CA perlu dibuat</p>
          <p className={`font-semibold ${summary.reportsDueCount ? "text-warning" : ""}`}>{summary.reportsDueCount}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <Tabs value={type} onValueChange={(v) => setType(v as typeof type)}>
          <TabsList>
            <TabsTrigger value="all">Semua</TabsTrigger>
            <TabsTrigger value="request">Pengajuan Dana</TabsTrigger>
            <TabsTrigger value="cash_advance">Cash Advance</TabsTrigger>
            <TabsTrigger value="medical">Medical</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex gap-2">
          <Select value={group} onValueChange={(v) => setGroup(v as typeof group)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Sedang berjalan</SelectItem>
              <SelectItem value="done">Selesai</SelectItem>
              <SelectItem value="rejected">Ditolak / batal</SelectItem>
              <SelectItem value="all">Semua status</SelectItem>
            </SelectContent>
          </Select>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9 w-56" placeholder="Cari nomor / keterangan" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Inbox className="h-10 w-10 mx-auto mb-2 opacity-40" />
          Tidak ada pengajuan pada filter ini.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((i) => (
            <Card key={`${i.type}-${i.id}`}>
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{TYPE_LABEL[i.type]}</Badge>
                      <span className="font-mono text-sm">{i.number}</span>
                      <Badge variant={GROUP_BADGE[i.group]}>{i.statusLabel}</Badge>
                      {i.waitingDays !== null && i.waitingDays >= 3 && (
                        <span className="text-xs text-warning">sudah {i.waitingDays} hari di tahap ini</span>
                      )}
                    </div>
                    <p className="text-sm">{i.title}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{rp(i.amount)}</p>
                    <p className="text-xs text-muted-foreground">dibuat {fmtDate(i.createdAt)}</p>
                  </div>
                </div>
                <Timeline item={i} />
                {i.rejectionReason && (
                  <p className="text-sm text-destructive">Alasan penolakan: {i.rejectionReason}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => navigate(i.link)}>
                    <FileText className="h-4 w-4" /> Lihat detail
                  </Button>
                  {i.group === "rejected" && i.type !== "medical" && (
                    <Button size="sm" className="gap-1" onClick={() => resubmit(i)}>
                      <Copy className="h-4 w-4" /> Ajukan ulang
                    </Button>
                  )}
                  {i.group === "done" && i.type !== "medical" && (
                    <Button size="sm" variant="ghost" className="gap-1" onClick={() => resubmit(i)}>
                      <Copy className="h-4 w-4" /> Duplikat
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default MySubmissions;
