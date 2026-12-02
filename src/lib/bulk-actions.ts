// Menjalankan aksi massal satu per satu (bukan paralel) agar pengecekan dana di server
// berjalan berurutan; satu kegagalan tidak menghentikan yang lain.

export interface BulkResult<T> {
  item: T;
  ok: boolean;
  error?: string;
}

export async function runSequential<T>(
  items: T[],
  action: (item: T) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
): Promise<BulkResult<T>[]> {
  const results: BulkResult<T>[] = [];
  let done = 0;
  for (const item of items) {
    try {
      await action(item);
      results.push({ item, ok: true });
    } catch (e) {
      results.push({ item, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
    done++;
    onProgress?.(done, items.length);
  }
  return results;
}

/** Status pos untuk peringatan dini */
export type LineAlert = "minus" | "critical" | "ok";
export function lineAlert(allocated: number, available: number, criticalPct = 10): LineAlert {
  if (available < 0) return "minus";
  if (allocated > 0 && (available / allocated) * 100 < criticalPct) return "critical";
  return "ok";
}
