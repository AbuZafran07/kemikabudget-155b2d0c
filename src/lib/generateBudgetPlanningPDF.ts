import type { DivisionBudget } from '@/hooks/useBudgetPlanning';
import { generateBudgetReportPDF } from './generateReportPDF';
import type { BudgetBreakdown } from './budget-reporting';

export const generateBudgetPlanningPDF = (
  budgets: DivisionBudget[],
  meta: {periodLabel:string;divisionLabel?:string},
  details: Map<string, BudgetBreakdown>
):void => {
  generateBudgetReportPDF(budgets.map(b=>({
    division:b.divisions?.name || '-',category:b.cost_categories?.name || '-',
    ...details.get(b.id), allocated:Number(b.allocated_amount),used:Number(b.used_amount),
    remaining:Number(b.allocated_amount)-Number(b.used_amount),
    utilization:b.allocated_amount>0 ? `${(100*b.used_amount/b.allocated_amount).toFixed(1)}%` : '0%',
  })),{year:String(budgets[0]?.budget_periods?.year || ''),periodLabel:meta.periodLabel,division:meta.divisionLabel});
};
