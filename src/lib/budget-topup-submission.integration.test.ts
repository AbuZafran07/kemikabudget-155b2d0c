/// <reference types="bun" />
import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const database = process.env.TOPUP_TEST_DATABASE_URL;
const requestId = "00000000-0000-0000-0000-000000000101";
const budgetId = "00000000-0000-0000-0000-000000000102";

function sql(query: string) {
  if (!database || !database.includes("localhost:55432")) {
    throw new Error("Set TOPUP_TEST_DATABASE_URL to an isolated localhost:55432 PostgreSQL database, never production.");
  }
  return execFileSync("psql", [database, "-X", "-v", "ON_ERROR_STOP=1", "-At", "-c", query], {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

function installFunctions() {
  const migration = readFileSync("drizzle/migrations/0017_fix_budget_topup_submission_trigger.sql", "utf8");
  const beforeWrite = migration.match(/CREATE OR REPLACE FUNCTION public\.budget_topup_before_write\(\)[\s\S]*?\n\$\$;/)?.[0];
  const itemTotal = migration.match(/CREATE OR REPLACE FUNCTION public\.budget_topup_item_total\(\)[\s\S]*?\n\$\$;/)?.[0];
  if (!beforeWrite || !itemTotal) throw new Error("Top-up trigger functions not found in migration");
  sql(`${beforeWrite}\n${itemTotal}
    CREATE TRIGGER budget_topup_before_write BEFORE INSERT OR UPDATE ON public.budget_topup_requests
      FOR EACH ROW EXECUTE FUNCTION public.budget_topup_before_write();
    CREATE TRIGGER budget_topup_item_total AFTER INSERT OR UPDATE OR DELETE ON public.budget_topup_items
      FOR EACH ROW EXECUTE FUNCTION public.budget_topup_item_total();`);
}

test.skipIf(!database)("submitting a top-up stores its total and budget snapshots without a self-update error", () => {
  sql(`CREATE TABLE public.divisions(id uuid PRIMARY KEY, code text);
    CREATE TABLE public.budget_periods(id uuid PRIMARY KEY, year integer);
    CREATE TABLE public.division_budgets(id uuid PRIMARY KEY, allocated_amount numeric, used_amount numeric);
    CREATE TABLE public.budget_topup_requests(
      id uuid PRIMARY KEY, topup_number text NOT NULL DEFAULT '', division_id uuid NOT NULL,
      period_id uuid NOT NULL, title text NOT NULL, reason text NOT NULL,
      total_amount numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'draft',
      requester_id uuid NOT NULL, submitted_at timestamptz,
      approved_at timestamptz, approved_by uuid, rejected_at timestamptz, rejected_by uuid,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.budget_topup_items(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), topup_id uuid NOT NULL,
      division_budget_id uuid NOT NULL, amount numeric NOT NULL,
      allocated_before numeric, used_before numeric
    );
    INSERT INTO public.divisions VALUES ('00000000-0000-0000-0000-000000000103', 'MKT');
    INSERT INTO public.budget_periods VALUES ('00000000-0000-0000-0000-000000000104', 2026);
    INSERT INTO public.division_budgets VALUES ('${budgetId}', 10000000, 4000000);`);
  installFunctions();
  sql(`INSERT INTO public.budget_topup_requests(id, division_id, period_id, title, reason, requester_id)
      VALUES ('${requestId}', '00000000-0000-0000-0000-000000000103',
        '00000000-0000-0000-0000-000000000104', 'Biaya pameran', 'Anggaran awal tidak mencukupi',
        '00000000-0000-0000-0000-000000000105');
    INSERT INTO public.budget_topup_items(topup_id, division_budget_id, amount)
      VALUES ('${requestId}', '${budgetId}', 2500000);`);
  expect(sql(`SELECT total_amount FROM public.budget_topup_requests WHERE id='${requestId}'`)).toBe("2500000");

  sql(`UPDATE public.budget_topup_requests SET status='submitted' WHERE id='${requestId}'`);

  expect(sql(`SELECT status || '|' || total_amount || '|' || (submitted_at IS NOT NULL)
    FROM public.budget_topup_requests WHERE id='${requestId}'`)).toBe("submitted|2500000|true");
  expect(sql(`SELECT allocated_before || '|' || used_before FROM public.budget_topup_items
    WHERE topup_id='${requestId}'`)).toBe("10000000|4000000");
});
