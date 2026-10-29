/**
 * Unit tests for useStorageInfoPanel
 */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useDataStore } from "@/core/stores/data-store";
import { DASHBOARD_UPLOAD_PATH } from "@/features/dashboard-shell/shell/first-import-journey";
import { useStorageInfoPanel } from "@/features/telecom/hooks/use-storage-info-panel";
import { useTelecomStore } from "@/features/telecom/store";
import * as duckdbModule from "@/platform/duckdb/duckdb";
import * as duckdbFs from "@/platform/duckdb/duckdb-fs";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

vi.mock("@/platform/duckdb/duckdb-fs", () => ({
  listLocalDatasets: vi.fn(),
  deleteLocalDataset: vi.fn(),
}));

vi.mock("@/platform/duckdb/duckdb", () => ({
  listRegisteredDatasets: vi.fn(),
}));

describe("useStorageInfoPanel", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient();

    vi.mocked(duckdbFs.listLocalDatasets).mockResolvedValue([
      {
        id: "ds_1",
        displayName: "Dataset 1",
        viewName: "ds_1",
        sourcePath: "/path/to/data.csv",
        cachePath: "/path/to/cache.parquet",
        sourceFormat: "csv",
        rowCount: 100,
        columns: [],
        createdAt: "2026-04-30T10:00:00Z",
        updatedAt: "2026-04-30T10:00:00Z",
      },
    ]);

    vi.mocked(duckdbFs.deleteLocalDataset).mockResolvedValue(undefined);
    vi.mocked(duckdbModule.listRegisteredDatasets).mockResolvedValue([]);

    useDataStore.setState({
      datasets: [
        {
          id: "ds_1",
          name: "Dataset 1",
          tableName: "ds_1",
          viewName: "ds_1",
          source: "upload",
          format: "csv",
          rowCount: 100,
          colCount: 2,
          sizeBytes: 1024,
          columns: [],
          tags: [],
          description: "",
          createdAt: "",
          updatedAt: "",
          qualityScore: 100,
        },
      ],
      activeDatasetId: "ds_1",
      loadedTableNames: ["ds_1"],
    });

    useTelecomSessionStore.setState({
      tableName: "ds_1",
      fileName: "data.csv",
      reportDate: "2026-04-30",
    });

    useTelecomStore.setState({
      fileName: "data.csv",
      reportDate: "2026-04-30",
    });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it("deletes dataset, clears all caches, and navigates to upload", async () => {
    const { result } = renderHook(() => useStorageInfoPanel("ds_1"), { wrapper });

    await act(async () => {
      await result.current.clearDatasetCache();
    });

    expect(duckdbFs.deleteLocalDataset).toHaveBeenCalledWith("ds_1");
    expect(useDataStore.getState().datasets).toHaveLength(0);
    expect(useDataStore.getState().activeDatasetId).toBeNull();
    expect(useTelecomSessionStore.getState().tableName).toBe("");
    expect(useTelecomStore.getState().fileName).toBe("");
    expect(mockPush).toHaveBeenCalledWith(DASHBOARD_UPLOAD_PATH);
  });
});
