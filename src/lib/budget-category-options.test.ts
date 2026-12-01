/// <reference types="bun" />
import { expect, test } from "bun:test";
import { getBudgetCategoryOptions } from "./budget-category-options";

const cats = [
  { id: "gaji", name: "Gaji" },
  { id: "atk", name: "ATK" },
  { id: "fee", name: "Fee Penjaja" },
  { id: "akm", name: "Akomodasi (Gov)" },
];
const budgets = [
  { division_id: "hrga", category_id: "gaji", period_id: "p26" },
  { division_id: "hrga", category_id: "atk", period_id: "p26" },
  { division_id: "hrga", category_id: "gaji", period_id: "p27" },
  { division_id: "sls", category_id: "fee", period_id: "p26" },
];

test("no division selected shows all", () => {
  const r = getBudgetCategoryOptions(cats, budgets, undefined, "p27", false);
  expect(r.options.length).toBe(4);
  expect(r.filtered).toBe(false);
});

test("division filtered by history, already budgeted hidden", () => {
  const r = getBudgetCategoryOptions(cats, budgets, "hrga", "p27", false);
  expect(r.options.map((c) => c.id)).toEqual(["atk"]);
  expect(r.filtered).toBe(true);
  expect(r.alreadyBudgeted).toBe(1);
  expect(r.hiddenCount).toBe(2);
});

test("show all still hides already budgeted", () => {
  const r = getBudgetCategoryOptions(cats, budgets, "hrga", "p27", true);
  expect(r.options.map((c) => c.id)).toEqual(["atk", "fee", "akm"]);
  expect(r.filtered).toBe(false);
});

test("division without history shows everything", () => {
  const r = getBudgetCategoryOptions(cats, budgets, "new", "p27", false);
  expect(r.options.length).toBe(4);
  expect(r.filtered).toBe(false);
});
