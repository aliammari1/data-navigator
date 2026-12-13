import { beforeEach, describe, expect, test, vi } from "vitest";
import type { StateStorage } from "zustand/middleware";

/**
 * Rollback rehearsal on a synthetic telecom workspace.
 *
 * Rehearsed steps:
 *   1. Seed the durable `store` namespace exactly as the pre-migration build wrote it.
 *   2. Boot the migrated stores (`@dn/telecom` session store + app session context) over it.
 *   3. Confirm the persisted data reads back unchanged, without conversion.
 *   4. Let the migrated code write, then read the raw payloads with a reader that only
 *      knows the pre-migration shape (what a rolled-back build would do).
 */
const durable = new Map<string, string>();

vi.mock("@/adapters/storage/drizzle-storage", () => ({
  createDrizzleStorage: (): StateStorage => ({
    getItem: (name) => durable.get(name) ?? null,
    setItem: (name, value) => {
      durable.set(name, value);
    },
    removeItem: (name) => {
      durable.delete(name);
    },
  }),
}));

// `canalRules` is no longer written: channel rules moved to the spec file. A rolled-back
// build still reads this payload, falling back to its own empty `canalRules` default.
const BASELINE_SESSION_KEYS = ["columnMapping", "fileName", "reportDate", "statusMapping"];
const BASELINE_CONTEXT_KEYS = ["fileName", "reportDate", "tableName"];

/** Pre-migration reader: plain zustand-persist envelope, nothing package specific. */
function baselineRead(key: string): { state: Record<string, unknown>; version: number } {
  return JSON.parse(durable.get(key) ?? "null");
}

describe("telecom rollback rehearsal (synthetic workspace)", () => {
  beforeEach(() => {
    durable.clear();
    vi.resetModules();
  });

  test("telecom-session-v1 and telecom-session-context-v1 survive a forward and back trip unchanged", async () => {
    const seededSession = {
      state: {
        columnMapping: { transactionId: "TXN_ID", transactionDate: "TXN_DATE" },
        statusMapping: [{ rawCode: "00", label: "OK", semantic: "success" }],
        canalRules: [],
        fileName: "synthetic-report.csv",
        reportDate: "2026-01-02",
      },
      version: 0,
    };
    const seededContext = {
      state: {
        tableName: "telecom_synthetic",
        fileName: "synthetic-report.csv",
        reportDate: "2026-01-02",
      },
      version: 1,
    };
    durable.set("telecom-session-v1", JSON.stringify(seededSession));
    durable.set("telecom-session-context-v1", JSON.stringify(seededContext));

    const { useTelecomStore } = await import("@/adapters/telecom/session-store");
    const { useTelecomSessionStore } = await import("@/core/stores/app-session-store");

    expect({
      fileName: useTelecomStore.getState().fileName,
      reportDate: useTelecomStore.getState().reportDate,
      statusMapping: useTelecomStore.getState().statusMapping,
      transactionId: useTelecomStore.getState().columnMapping.transactionId,
      context: {
        tableName: useTelecomSessionStore.getState().tableName,
        fileName: useTelecomSessionStore.getState().fileName,
        reportDate: useTelecomSessionStore.getState().reportDate,
      },
    }).toEqual({
      fileName: "synthetic-report.csv",
      reportDate: "2026-01-02",
      statusMapping: seededSession.state.statusMapping,
      transactionId: "TXN_ID",
      context: seededContext.state,
    });

    useTelecomStore.getState().setFileName("after-migration.csv");
    useTelecomSessionStore.getState().setSession({ fileName: "after-migration.csv" });

    const session = baselineRead("telecom-session-v1");
    const context = baselineRead("telecom-session-context-v1");
    expect({
      sessionKeys: Object.keys(session.state).sort(),
      sessionVersion: session.version,
      sessionFile: session.state.fileName,
      contextKeys: Object.keys(context.state).sort(),
      contextVersion: context.version,
      contextFile: context.state.fileName,
    }).toEqual({
      sessionKeys: BASELINE_SESSION_KEYS,
      sessionVersion: 0,
      sessionFile: "after-migration.csv",
      contextKeys: BASELINE_CONTEXT_KEYS,
      contextVersion: 1,
      contextFile: "after-migration.csv",
    });
  });
});
