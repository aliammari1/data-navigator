import { describe, expect, it, vi } from "vitest";
import { createStorageStatsService, type StorageStatsAdapter } from "../src/storage-stats.js";

function makeAdapter(overrides: Partial<StorageStatsAdapter> = {}): StorageStatsAdapter {
  return {
    namespaces: {
      parquetCache: "parquet-cache",
      modelWeights: "models",
      pmtiles: "pmtiles",
      pyodide: "pyodide",
    },
    getStorageInfo: vi.fn().mockResolvedValue({
      usedMB: 120,
      quotaMB: 5000,
      pct: 2,
      isPersistent: true,
      supported: true,
    }),
    isOpfsAvailable: vi.fn().mockReturnValue(true),
    dirSize: vi.fn().mockResolvedValue(1024),
    deleteDir: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("createStorageStatsService", () => {
  it("returns zeroed cache entries without probing dirSize when OPFS is unavailable", async () => {
    const adapter = makeAdapter({ isOpfsAvailable: vi.fn().mockReturnValue(false) });
    const service = createStorageStatsService(adapter);

    const stats = await service.readStorageStats();

    expect(stats.opfsAvailable).toBe(false);
    expect(stats.caches).toHaveLength(4);
    expect(stats.caches.every((c) => c.bytes === 0)).toBe(true);
    expect(adapter.dirSize).not.toHaveBeenCalled();
  });

  it("reads per-namespace sizes and falls back to 0 when dirSize rejects", async () => {
    const dirSize = vi.fn().mockImplementation((dir: string) => {
      if (dir === "models") return Promise.reject(new Error("opfs failure"));
      return Promise.resolve(2048);
    });
    const adapter = makeAdapter({ dirSize });
    const service = createStorageStatsService(adapter);

    const stats = await service.readStorageStats();
    const byId = Object.fromEntries(stats.caches.map((c) => [c.id, c.bytes]));

    expect(stats.opfsAvailable).toBe(true);
    expect(byId.modelWeights).toBe(0);
    expect(byId.parquetCache).toBe(2048);
    expect(byId.pmtiles).toBe(2048);
    expect(byId.pyodide).toBe(2048);
  });

  it("clears a cache namespace only when OPFS is available", async () => {
    const unavailable = makeAdapter({ isOpfsAvailable: vi.fn().mockReturnValue(false) });
    await createStorageStatsService(unavailable).clearCacheNamespace("modelWeights");
    expect(unavailable.deleteDir).not.toHaveBeenCalled();

    const available = makeAdapter();
    await createStorageStatsService(available).clearCacheNamespace("modelWeights");
    expect(available.deleteDir).toHaveBeenCalledWith("models");
  });
});
