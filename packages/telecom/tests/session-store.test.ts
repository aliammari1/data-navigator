import { describe, expect, test } from "vitest";
import type { StateStorage } from "zustand/middleware";
import { bindTelecomQueryHost, runReadOnlyQuery } from "../src/domain/host-port";
import { createTelecomStore } from "../src/domain/session-store";

function memoryStorage(): StateStorage & { entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (name) => entries.get(name) ?? null,
    setItem: (name, value) => {
      entries.set(name, value);
    },
    removeItem: (name) => {
      entries.delete(name);
    },
  };
}

describe("createTelecomStore", () => {
  test("persists session fields under the frozen telecom-session-v1 key and rehydrates them", () => {
    const storage = memoryStorage();
    const store = createTelecomStore(storage);

    store.getState().setFileName("report.csv");
    store.getState().setReportDate("2026-01-02");
    store.getState().setCommandOpen(true);

    const persisted = JSON.parse(storage.entries.get("telecom-session-v1") ?? "{}");
    expect(Object.keys(persisted.state).sort()).toEqual([
      "columnMapping",
      "fileName",
      "reportDate",
      "statusMapping",
    ]);

    const rehydrated = createTelecomStore(storage);
    expect({
      fileName: rehydrated.getState().fileName,
      reportDate: rehydrated.getState().reportDate,
      commandOpen: rehydrated.getState().commandOpen,
    }).toEqual({ fileName: "report.csv", reportDate: "2026-01-02", commandOpen: false });
  });
});

describe("createTelecomStore legacy state", () => {
  test("drops channel rules persisted by older builds, since the spec file owns them", () => {
    const storage = memoryStorage();
    storage.setItem(
      "telecom-session-v1",
      JSON.stringify({ state: { fileName: "old.csv", canalRules: [{ id: "x" }] }, version: 0 }),
    );

    const state = createTelecomStore(storage).getState();

    expect({ fileName: state.fileName, hasCanalRules: "canalRules" in state }).toEqual({
      fileName: "old.csv",
      hasCanalRules: false,
    });
  });
});

describe("query host port", () => {
  test("delegates to the bound host", async () => {
    bindTelecomQueryHost(async (sql) => [{ sql }]);
    await expect(runReadOnlyQuery("SELECT 1")).resolves.toEqual([{ sql: "SELECT 1" }]);
  });
});
