import { describe, expect, it, vi } from "vitest";
import { parseCSV } from "../src/parsers/index.js";
import { createRefreshCoordinator, useImportSession } from "../src/session/index.js";

describe("@dn/data-import portable logic", () => {
  it("parses CSV into the shared ParsedData shape", () => {
    expect(parseCSV("a,b\n1,2").columns.length).toBe(2);
  });

  it("deduplicates a committed (datasetId, generation) pair through injected ports", async () => {
    const notify = vi.fn(async () => ({ runIds: ["r1"] }));
    const coordinator = createRefreshCoordinator({ notify, isAvailable: () => true });
    const first = await coordinator.onImportCommitted({ datasetId: "d", generation: "g" });
    const second = await coordinator.onImportCommitted({ datasetId: "d", generation: "g" });
    expect({ first, second, calls: notify.mock.calls.length }).toEqual({
      first: { triggered: true, runIds: ["r1"] },
      second: { triggered: false, runIds: [] },
      calls: 1,
    });
  });

  it("keeps the import session keyed by id", () => {
    useImportSession.getState().reset();
    expect(Object.keys(useImportSession.getState().files)).toEqual([]);
  });
});
