/// <reference types="bun" />
import { expect, test } from "bun:test";
import { extractDate, extractTotal, parseAmountToken, parseReceipt } from "./receipt-parser";

test("amount tokens", () => {
  expect(parseAmountToken("125.000")).toBe(125000);
  expect(parseAmountToken("Rp1.250.000,00")).toBe(1250000);
  expect(parseAmountToken("1,250,000.00")).toBe(1250000);
  expect(parseAmountToken("45000")).toBe(45000);
});

test("total prefers TOTAL line over subtotal/cash/change", () => {
  const text = `INDOMARET CIPUTAT
12/11/2026 08:31
AQUA 600ML   2 x 4.000   8.000
ROTI          15.500
SUBTOTAL      23.500
PPN            2.350
TOTAL         25.850
TUNAI         50.000
KEMBALI       24.150`;
  expect(extractTotal(text)).toBe(25850);
  expect(extractDate(text)).toBe("2026-11-12");
  expect(parseReceipt(text).merchant).toBe("INDOMARET CIPUTAT");
});

test("grand total wins", () => {
  expect(extractTotal("Total 100.000\nService 10.000\nGrand Total Rp 110.000")).toBe(110000);
});

test("dates in several formats", () => {
  expect(extractDate("Tgl: 2026-12-01")).toBe("2026-12-01");
  expect(extractDate("05-12-26 14:00")).toBe("2026-12-05");
  expect(extractDate("Jakarta, 3 Des 2026")).toBe("2026-12-03");
  expect(extractDate("31/02/2026")).toBeNull();
});

test("no keyword falls back to largest", () => {
  expect(extractTotal("Parkir\n5.000\n12.000")).toBe(12000);
  expect(extractTotal("tidak ada angka")).toBeNull();
});
