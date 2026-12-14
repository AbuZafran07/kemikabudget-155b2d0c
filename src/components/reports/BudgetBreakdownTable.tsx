import { useSearchParams } from 'react-router-dom';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination } from '@/components/common/TablePagination';
import { BUDGET_COLUMNS, BUDGET_NOTE, sumBreakdowns, type BudgetBreakdown } from '@/lib/budget-reporting';
import { formatRp } from '@/lib/budget-brake';
export default function BudgetBreakdownTable({rows}: {rows: {id: string; division: string; category: string; breakdown: BudgetBreakdown}[]}) {
  const [params, setParams] = useSearchParams();
  const size = [10,25,50].includes(Number(params.get('budgetSize'))) ? Number(params.get('budgetSize')) : 10;
  const page = Math.min(Math.max(1, Number(params.get('budgetPage')) || 1), Math.max(1, Math.ceil(rows.length / size)));
  const update = (key: string, value: number) => setParams(p => { p.set(key, String(value)); if(key === 'budgetSize') p.set('budgetPage','1'); return p; });
  const visible = rows.slice((page-1)*size, page*size), total = sumBreakdowns(rows.map(r=>r.breakdown));
  return <div className="space-y-4">
    <p className="text-xs text-muted-foreground">{BUDGET_NOTE}</p>
    <div className="hidden lg:block overflow-x-auto"><Table><TableHeader><TableRow>
      <TableHead>Divisi / Pos</TableHead>{BUDGET_COLUMNS.map(([k,label])=><TableHead key={k} className="text-right min-w-[125px]">{label}</TableHead>)}
    </TableRow></TableHeader><TableBody>
      {visible.map(r=><TableRow key={r.id}><TableCell className="min-w-[180px]">{r.division}<div className="text-xs text-muted-foreground">{r.category}</div></TableCell>
        {BUDGET_COLUMNS.map(([k])=><TableCell key={k} className={`text-right tabular-nums ${k === 'available' && r.breakdown[k] < 0 ? 'text-destructive' : ''}`}>{formatRp(r.breakdown[k])}</TableCell>)}
      </TableRow>)}
      <TableRow className="font-semibold bg-muted/50"><TableCell>Total terfilter</TableCell>{BUDGET_COLUMNS.map(([k])=><TableCell key={k} className="text-right">{formatRp(total[k])}</TableCell>)}</TableRow>
    </TableBody></Table></div>
    <div className="lg:hidden space-y-3">{visible.map(r=><div key={r.id} className="border rounded-lg p-4"><p className="font-semibold">{r.division} · {r.category}</p><dl className="mt-3 space-y-2">{BUDGET_COLUMNS.map(([k,label])=><div key={k} className="flex justify-between gap-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="text-right">{formatRp(r.breakdown[k])}</dd></div>)}</dl></div>)}<p className="font-semibold">Total Pagu Berjalan: {formatRp(total.allocated)} · Sisa Bebas: {formatRp(total.available)}</p></div>
    {!rows.length && <p className="text-center text-muted-foreground py-6">Tidak ada data anggaran</p>}
    <TablePagination currentPage={page} totalItems={rows.length} pageSize={size} onPageChange={p=>update('budgetPage',p)} onPageSizeChange={s=>update('budgetSize',s)}/>
  </div>;
}
