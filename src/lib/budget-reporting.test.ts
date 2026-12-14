/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { budgetBreakdown, caExpenseAmount, expenseStatuses, readReportRows } from './budget-reporting';
test('approved topup and transfers reconcile original and current pagu; pending topup never increases available', () => {
  const b = budgetBreakdown({id:'a',allocated_amount:1_500_000,used_amount:300_000}, [
    {division_budget_id:'a',movement_type:'top_up',amount:400_000},
    {division_budget_id:'a',movement_type:'transfer_in',amount:200_000},
    {division_budget_id:'a',movement_type:'transfer_out',amount:100_000}], [], undefined, 700_000);
  expect(b.initial).toBe(1_000_000); expect(b.available).toBe(1_200_000); expect(b.topupPending).toBe(700_000);
});
test('partial settlement and revision reversals net CA commitments without counting approved unpaid twice', () => {
  const entries = [ ['commitment_add',600_000],['commitment_release',600_000],['commitment_add',600_000],['commitment_release',200_000] ];
  const b = budgetBreakdown({id:'a',allocated_amount:1_000_000,used_amount:200_000}, [], entries.map(([type,amount])=>({division_budget_id:'a',entry_type:String(type),amount:Number(amount),reference_type:'cash_advance'})), {pendingRequest:100_000,approvedUnpaid:150_000,held:50_000});
  expect(b.pendingCa).toBe(400_000); expect(b.remaining).toBe(800_000); expect(b.available).toBe(250_000);
});
test('settled CA with zero realization stays zero', ()=>expect(caExpenseAmount({status:'settled',total_amount:500_000,total_realized:0})).toBe(0));
test('submitted filter includes review, all excludes drafts and rejected', ()=>{expect(expenseStatuses('submitted')).toEqual(['submitted','under_review']); expect(expenseStatuses('all')).not.toContain('draft'); expect(expenseStatuses('all')).not.toContain('rejected');});
test('complete reads fetch later pages and propagate failures instead of partial financial totals', async ()=>{
 const all = await readReportRows(()=>({range:async (from:number)=>({data:from===0?Array(500).fill(1):[2],error:null})})); expect(all.length).toBe(501);
 await expect(readReportRows(()=>({range:async()=>({data:null,error:new Error('blocked')})}))).rejects.toThrow('blocked');
});
