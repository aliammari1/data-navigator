import { describe, expect, it } from "vitest";
import {
  ANALYTICS_CACHE_DB,
  AUTH_DB_FILE,
  compress,
  DUCKDB_PARQUET_SUFFIX,
  decompress,
  deepMergeDefaults,
  durablePersist,
  makeDeepMergeMigrate,
  pickKeys,
  STORAGE_KEYS,
} from "../src/index.js";

describe("STORAGE_KEYS frozen contracts", () => {
  it("preserves all frozen storage key values verbatim", () => {
    expect(STORAGE_KEYS).toEqual({
      lanPeer: "telecom-lan-peer-v2",
      lanWsUrl: "telecom-lan-ws-url-v2",
      lanRoom: "telecom-lan-room-v2",
      lanPairingCode: "telecom-lan-pairing-code-v1",
      collabUsername: "collab:username",
      collabHubStore: "collab-hub-store",
      legacyAuditEvents: "audit:events",
      theme: "theme",
      workspaceActivity: "workspace-activity-v1",
      appContext: "app-context-v1",
      telecomSessionContext: "telecom-session-context-v1",
      dashboardHistory: "data-navigator-dashboard-history",
      datasets: "data-navigator-datasets",
      folders: "data-navigator-folders",
      settings: "data-navigator-settings",
      settingsBackup: "data-navigator-settings-backup",
      desktop: "data-navigator-desktop",
      shell: "data-navigator-shell",
      legacyDashboardAccess: "data-navigator-dashboard-access-v1",
    });
  });
});

describe("storage constants", () => {
  it("exports frozen storage path constants", () => {
    expect({
      DUCKDB_PARQUET_SUFFIX,
      ANALYTICS_CACHE_DB,
      AUTH_DB_FILE,
    }).toEqual({
      DUCKDB_PARQUET_SUFFIX: ".parquet",
      ANALYTICS_CACHE_DB: "data-navigator-analytics-cache",
      AUTH_DB_FILE: "auth.db",
    });
  });
});

describe("persist helpers", () => {
  it("deep-merges nested defaults and drops unknown keys", () => {
    const defaults = {
      theme: "system",
      nested: { a: 1, b: 2 },
    };
    const merged = deepMergeDefaults(defaults, {
      theme: "dark",
      nested: { a: 10 },
      stale: "removed",
    });
    expect(merged).toEqual({
      theme: "dark",
      nested: { a: 10, b: 2 },
    });
  });

  it("composes versioned migrate and partialize via durablePersist", () => {
    type SampleState = { count: number; label: string; increment: () => void };
    const config = durablePersist<SampleState>({
      name: "sample-store",
      version: 2,
      getDefaults: () => ({ count: 0, label: "init", increment: () => {} }),
      persistKeys: ["count", "label"],
      transforms: {
        2: (state) => ({ ...state, label: `v2:${String(state.label ?? "none")}` }),
      },
    });

    const migrated = config.migrate({ count: 5, label: "old" }, 1);
    expect({ count: migrated.count, label: migrated.label }).toEqual({
      count: 5,
      label: "v2:old",
    });

    const partial = config.partialize({ count: 3, label: "ok", increment: () => {} });
    expect(partial).toEqual({ count: 3, label: "ok" });
  });

  it("supports pickKeys and makeDeepMergeMigrate directly", () => {
    const pick = pickKeys<{ a: number; b: string; c: boolean }, "a" | "c">(["a", "c"]);
    expect(pick({ a: 1, b: "skip", c: true })).toEqual({ a: 1, c: true });

    const migrate = makeDeepMergeMigrate(() => ({ a: 1, b: 2 }));
    expect(migrate(null, 0)).toEqual({ a: 1, b: 2 });
  });
});

describe("compression", () => {
  it("round-trips structured JSON payloads", async () => {
    const payload = { kpi: 42, items: ["a", "b"], nested: { ok: true } };
    const buffer = await compress(payload);
    expect(buffer).toBeInstanceOf(ArrayBuffer);
    expect(await decompress(buffer)).toEqual(payload);
  });
});
