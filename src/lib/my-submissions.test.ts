/// <reference types="bun" />
import { expect, test } from "bun:test";
import { addDays, buildSubmissionItems, itemsForMonth, summarize } from "./my-submissions";

const now = new Date("2026-12-10T05:00:00Z");
const base = { submitted_at: null, approved_at: null, rejected_at: null, paid_at: null, settled_at: null, rejection_reason: null };

test("request timeline: submitted waiting", () => {
  const [i] = buildSubmissionItems([{ ...base, id: "r1", request_number: "R1", description: "ATK", amount: 100, approved_amount: null,
    status: "submitted", created_at: "2026-12-01T00:00:00Z", submitted_at: "2026-12-05T00:00:00Z" }], [], [], { now });
  expect(i.statusLabel).toBe("Menunggu persetujuan");
  expect(i.group).toBe("in_progress");
  expect(i.waitingDays).toBe(5);
  expect(i.steps.map((s) => s.state)).toEqual(["done", "current", "todo"]);
});

test("rejected request shows reason and rejected step", () => {
  const [i] = buildSubmissionItems([{ ...base, id: "r2", request_number: "R2", description: "x", amount: 100, approved_amount: null,
    status: "rejected", created_at: "2026-12-01T00:00:00Z", submitted_at: "2026-12-01T01:00:00Z", rejected_at: "2026-12-02T00:00:00Z",
    rejection_reason: "Kurang lampiran" }], [], [], { now });
  expect(i.group).toBe("rejected");
  expect(i.rejectionReason).toBe("Kurang lampiran");
  expect(i.steps.map((s) => s.label)).toEqual(["Diajukan", "Ditolak"]);
  expect(i.waitingDays).toBeNull();
});

test("paid CA needs report with due date", () => {
  const [i] = buildSubmissionItems([], [{ ...base, id: "c1", ca_number: "CA1", purpose: "Dinas", total_amount: 500, status: "paid",
    created_at: "2026-11-20T00:00:00Z", submitted_at: "2026-11-20T00:00:00Z", approved_at: "2026-11-21T00:00:00Z",
    paid_at: "2026-12-01T00:00:00Z", activity_end_date: "2026-12-05" }], [], { now, settlementDueDays: 7 });
  expect(i.settlementDue).toBe("2026-12-12");
  expect(i.steps.map((s) => s.state)).toEqual(["done", "done", "done", "current"]);
});

test("medical steps and summary", () => {
  const items = buildSubmissionItems([], [], [{ id: "m1", claim_number: "M1", patient_name: "Andi", claim_amount: 300, approved_amount: 250,
    status: "paid", created_at: "2026-12-01T00:00:00Z", submitted_at: "2026-12-01T00:00:00Z", reviewed_hrga_at: "2026-12-02T00:00:00Z",
    reviewed_finance_at: "2026-12-03T00:00:00Z", approved_at: "2026-12-04T00:00:00Z", rejected_at: null, paid_at: "2026-12-05T00:00:00Z",
    closed_at: null, rejection_reason: null }], { now });
  expect(items[0].amount).toBe(250);
  const s = summarize(items, now);
  expect(s.paidThisMonthAmount).toBe(250);
  expect(itemsForMonth(items, "2026-12").length).toBe(1);
  expect(itemsForMonth(items, "2026-11").length).toBe(0);
});

test("addDays", () => {
  expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
});
