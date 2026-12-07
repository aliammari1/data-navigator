import {
  STORAGE_KEYS as packageStorageKeys,
  STORAGE_KEYS as platformKeysStorageKeys,
} from "@dn/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STORAGE_KEYS as adaptersStorageKeys,
  createDrizzleStorage as createFromAdaptersBarrel,
  createDrizzleStorage as createFromPlatformBarrel,
  STORAGE_KEYS as platformBarrelStorageKeys,
} from "@/adapters/storage";
import {
  createDrizzleStorage as createFromAdapters,
  createDrizzleStorage as createFromPlatform,
  __resetDurableSyncForTests as resetFromAdapters,
  __resetDurableSyncForTests as resetFromPlatform,
} from "@/adapters/storage/drizzle-storage";

type SettingsBridge = {
  get: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  export: ReturnType<typeof vi.fn>;
};

function installSettingsBridge(initialRows: Record<string, string> = {}): {
  bridge: SettingsBridge;
  sqliteRows: Map<string, string>;
} {
  const sqliteRows = new Map<string, string>(Object.entries(initialRows));

  const bridge: SettingsBridge = {
    get: vi.fn(async (namespace: string, key: string) => {
      const value = sqliteRows.get(`${namespace}:${key}`) ?? null;
      return { value, updatedAt: value !== null ? "2026-12-04T00:00:00.000Z" : null };
    }),
    set: vi.fn(async (namespace: string, key: string, value: string) => {
      sqliteRows.set(`${namespace}:${key}`, value);
      return "2026-12-04T00:00:00.000Z";
    }),
    delete: vi.fn(async (namespace: string, key: string) => {
      sqliteRows.delete(`${namespace}:${key}`);
    }),
    export: vi.fn(async () => Object.fromEntries(sqliteRows.entries())),
  };

  (window as unknown as { electronSettings?: SettingsBridge }).electronSettings = bridge;
  return { bridge, sqliteRows };
}

function removeSettingsBridge(): void {
  (window as unknown as { electronSettings?: SettingsBridge }).electronSettings = undefined;
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("storage hydration invariants", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetFromAdapters();
    removeSettingsBridge();
  });

  afterEach(() => {
    removeSettingsBridge();
    vi.restoreAllMocks();
  });

  it("prefers localStorage when both localStorage and SQLite are present and performs a one-time background sync", async () => {
    const key = packageStorageKeys.settings;
    const localPayload = JSON.stringify({ state: { theme: "dark" }, version: 5 });
    const sqlitePayload = JSON.stringify({ state: { theme: "light" }, version: 5 });

    window.localStorage.setItem(key, localPayload);
    const { bridge, sqliteRows } = installSettingsBridge({
      [`settings:${key}`]: sqlitePayload,
    });

    const storage = createFromAdapters({ namespace: "settings" });

    const firstRead = await storage.getItem(key);
    await flushMicrotasks();

    const secondRead = await storage.getItem(key);
    await flushMicrotasks();

    expect({
      firstRead,
      secondRead,
      sqliteValueAfterSync: sqliteRows.get(`settings:${key}`),
      getCalls: bridge.get.mock.calls.length,
      setCalls: bridge.set.mock.calls.length,
    }).toEqual({
      firstRead: localPayload,
      secondRead: localPayload,
      sqliteValueAfterSync: localPayload,
      getCalls: 0,
      setCalls: 1,
    });
  });

  it("restores from SQLite and backfills localStorage when localStorage is missing", async () => {
    const key = packageStorageKeys.datasets;
    const sqlitePayload = JSON.stringify({ state: { datasets: [{ id: "syn-1" }] }, version: 1 });
    const { bridge } = installSettingsBridge({
      [`store:${key}`]: sqlitePayload,
    });

    const storage = createFromAdapters({ namespace: "store" });
    const hydrated = await storage.getItem(key);

    expect({
      hydrated,
      backfilledLocal: window.localStorage.getItem(key),
      getCalls: bridge.get.mock.calls.length,
      setCalls: bridge.set.mock.calls.length,
    }).toEqual({
      hydrated: sqlitePayload,
      backfilledLocal: sqlitePayload,
      getCalls: 1,
      setCalls: 0,
    });
  });

  it("operates on localStorage without throwing when SQLite bridge is missing/unavailable", async () => {
    const key = packageStorageKeys.folders;
    const payload = JSON.stringify({ state: { folders: [{ id: "f-1" }] }, version: 1 });
    const onError = vi.fn();

    const storage = createFromAdapters({ namespace: "store", onError });

    expect(await storage.getItem(key)).toBeNull();

    expect(() => storage.setItem(key, payload)).not.toThrow();
    expect(await storage.getItem(key)).toBe(payload);

    expect(() => storage.removeItem(key)).not.toThrow();
    expect(window.localStorage.getItem(key)).toBeNull();
    await flushMicrotasks();
    expect(onError).not.toHaveBeenCalled();
  });

  it("recovers cleanly on restart / re-hydration after an interrupted cold hydration", async () => {
    const key = packageStorageKeys.dashboardHistory;
    const durablePayload = JSON.stringify({ state: { entries: [{ id: "h-1" }] }, version: 1 });

    // First boot: SQLite read hangs and then rejects as if the renderer restarted mid-hydration
    let rejectFirstRead!: (reason?: unknown) => void;
    const firstReadPromise = new Promise<{ value: string | null; updatedAt: string | null }>(
      (_resolve, reject) => {
        rejectFirstRead = reject;
      },
    );

    const { bridge } = installSettingsBridge({
      [`dashboard-history:${key}`]: durablePayload,
    });
    bridge.get.mockImplementationOnce(() => firstReadPromise);

    const onError = vi.fn();
    const firstBootStorage = createFromAdapters({
      namespace: "dashboard-history",
      onError,
    });

    const interruptedHydration = firstBootStorage.getItem(key);

    // Simulated restart while first hydration is in-flight
    rejectFirstRead(new Error("hydration interrupted by reload"));
    const firstResult = await interruptedHydration;

    expect({
      firstResult,
      localAfterInterruption: window.localStorage.getItem(key),
      onErrorCalls: onError.mock.calls.length,
    }).toEqual({
      firstResult: null,
      localAfterInterruption: null,
      onErrorCalls: 1,
    });

    // Restarted session re-hydrates from SQLite and backfills localStorage
    resetFromAdapters();
    const restartedStorage = createFromAdapters({
      namespace: "dashboard-history",
      onError,
    });
    const recovered = await restartedStorage.getItem(key);

    // Subsequent read hits warm localStorage and mirrors once
    const warmRead = await restartedStorage.getItem(key);
    await flushMicrotasks();

    expect({
      recovered,
      warmRead,
      localAfterRecovery: window.localStorage.getItem(key),
      setCalls: bridge.set.mock.calls.length,
    }).toEqual({
      recovered: durablePayload,
      warmRead: durablePayload,
      localAfterRecovery: durablePayload,
      setCalls: 1,
    });
  });

  it("shares a single durablySynced singleton across mixed platform and adapter imports with a single write", async () => {
    const key = packageStorageKeys.shell;
    const payload = JSON.stringify({ state: { sidebarCollapsed: true }, version: 1 });
    window.localStorage.setItem(key, payload);

    const { bridge } = installSettingsBridge();

    // Verify canonical function and key registry identity across all entrypoints
    expect(createFromPlatform).toBe(createFromAdapters);
    expect(createFromPlatformBarrel).toBe(createFromAdapters);
    expect(createFromAdaptersBarrel).toBe(createFromAdapters);
    expect(resetFromPlatform).toBe(resetFromAdapters);
    expect(platformKeysStorageKeys).toBe(packageStorageKeys);
    expect(platformBarrelStorageKeys).toBe(packageStorageKeys);
    expect(adaptersStorageKeys).toBe(packageStorageKeys);

    const oldImportStorage = createFromPlatform({ namespace: "shell" });
    const newImportStorage = createFromAdapters({ namespace: "shell" });

    // Read via old path first, then via new path — shared durablySynced Set must emit ONE write
    const fromOld = await oldImportStorage.getItem(key);
    const fromNew = await newImportStorage.getItem(key);
    await flushMicrotasks();

    expect({
      fromOld,
      fromNew,
      setCalls: bridge.set.mock.calls.length,
      firstCallArgs: bridge.set.mock.calls[0],
    }).toEqual({
      fromOld: payload,
      fromNew: payload,
      setCalls: 1,
      firstCallArgs: ["shell", key, payload],
    });
  });
});
