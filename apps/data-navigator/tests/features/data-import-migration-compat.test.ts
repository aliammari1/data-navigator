import { describe, expect, it, vi } from "vitest";
import { createRefreshCoordinator } from "@/adapters/import/refresh-coordinator";

describe("data-import migration compatibility", () => {
  it("notifies the operations refresh once per committed import generation", async () => {
    const notify = vi.fn(async () => ({ runIds: [] as string[] }));
    const coordinator = createRefreshCoordinator({ notify, isAvailable: () => true });
    await coordinator.onImportCommitted({ datasetId: "d", generation: "g" });
    await coordinator.onImportCommitted({ datasetId: "d", generation: "g" });
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
