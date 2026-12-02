/// <reference types="bun" />
import { expect, test } from "bun:test";
import { lineAlert, runSequential } from "./bulk-actions";

test("runSequential keeps going after failures and runs in order", async () => {
  const order: number[] = [];
  const progress: number[] = [];
  const res = await runSequential([1, 2, 3], async (n) => {
    order.push(n);
    if (n === 2) throw new Error("dana tidak cukup");
  }, (d) => progress.push(d));
  expect(order).toEqual([1, 2, 3]);
  expect(res.map((r) => r.ok)).toEqual([true, false, true]);
  expect(res[1].error).toBe("dana tidak cukup");
  expect(progress).toEqual([1, 2, 3]);
});

test("lineAlert", () => {
  expect(lineAlert(1000, -1)).toBe("minus");
  expect(lineAlert(1000, 50)).toBe("critical");
  expect(lineAlert(1000, 100)).toBe("ok");
  expect(lineAlert(0, 0)).toBe("ok");
});
