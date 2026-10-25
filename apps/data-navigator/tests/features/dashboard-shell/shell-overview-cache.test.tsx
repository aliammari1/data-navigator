import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShellOverviewScreen } from "@/features/dashboard-shell/screens/shell-overview-screen";
import * as duckdbFs from "@/platform/duckdb/duckdb-fs";

vi.mock("@/platform/duckdb/duckdb-fs", () => ({
  listLocalDatasets: vi.fn(),
  deleteLocalDataset: vi.fn(),
}));

vi.mock(import("@/platform/storage"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getStorageInfo: vi.fn().mockResolvedValue({
      usedMB: 120,
      quotaMB: 2048,
      isPersistent: true,
    }),
  };
});

describe("ShellOverviewScreen DuckDB Parquet Cache Management", () => {
  const mockDatasets = [
    {
      id: "telecom-1m",
      displayName: "DailyTransactions_1M",
      viewName: "daily_transactions_1m",
      sourcePath: "/home/user/Documents/DailyTransactions_synthetic_1M.csv",
      cachePath: "/home/user/.data-navigator/cache/daily_transactions_1m.parquet",
      sourceFormat: "csv" as const,
      rowCount: 1000000,
      columns: [
        { name: "id", type: "BIGINT", nullable: false },
        { name: "canal", type: "VARCHAR", nullable: true },
      ],
      createdAt: "2026-04-30T10:00:00Z",
      updatedAt: "2026-04-30T10:00:00Z",
    },
    {
      id: "telecom-kpi",
      displayName: "Canal_Summary",
      viewName: "canal_summary",
      sourcePath: "/home/user/Documents/canal_summary.parquet",
      cachePath: "/home/user/.data-navigator/cache/canal_summary.parquet",
      sourceFormat: "parquet" as const,
      rowCount: 250,
      columns: [{ name: "canal", type: "VARCHAR", nullable: false }],
      createdAt: "2026-04-30T11:00:00Z",
      updatedAt: "2026-04-30T11:00:00Z",
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(duckdbFs.listLocalDatasets).mockResolvedValue(mockDatasets);
    vi.mocked(duckdbFs.deleteLocalDataset).mockResolvedValue(undefined);
  });

  it("renders the DuckDB Parquet cache panel and displays cached tables & rows", async () => {
    render(<ShellOverviewScreen />);

    expect(await screen.findByTestId("duckdb-parquet-cache-panel")).toBeInTheDocument();
    expect(screen.getByText("Cache DuckDB & Tables Parquet")).toBeInTheDocument();

    // Verify aggregate statistics
    expect(screen.getByText("DailyTransactions_1M")).toBeInTheDocument();
    expect(screen.getByText("Canal_Summary")).toBeInTheDocument();
    expect(screen.getByText("1 000 000 lignes")).toBeInTheDocument();
    expect(screen.getByText("250 lignes")).toBeInTheDocument();

    // Verify clear all button exists
    expect(screen.getByTestId("clear-parquet-cache-btn")).toBeInTheDocument();
  });

  it("deletes an individual dataset when clicking its delete button", async () => {
    render(<ShellOverviewScreen />);

    const deleteBtn = await screen.findByTestId("delete-cached-dataset-telecom-1m");
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(duckdbFs.deleteLocalDataset).toHaveBeenCalledWith("telecom-1m");
    });
  });

  it("shows confirmation banner when clicking Vider le cache Parquet and clears all datasets upon confirmation", async () => {
    render(<ShellOverviewScreen />);

    const clearBtn = await screen.findByTestId("clear-parquet-cache-btn");
    fireEvent.click(clearBtn);

    // Confirmation banner is now visible
    expect(screen.getByText(/Confirmer la suppression des 2 tables en cache/)).toBeInTheDocument();

    // Click confirmation
    const confirmBtn = screen.getByTestId("confirm-clear-cache-btn");
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(duckdbFs.deleteLocalDataset).toHaveBeenCalledWith("telecom-1m");
      expect(duckdbFs.deleteLocalDataset).toHaveBeenCalledWith("telecom-kpi");
    });
  });

  it("renders empty state message when no datasets exist", async () => {
    vi.mocked(duckdbFs.listLocalDatasets).mockResolvedValue([]);

    render(<ShellOverviewScreen />);

    expect(await screen.findByText("Aucun dataset dans le cache Parquet")).toBeInTheDocument();
    expect(screen.queryByTestId("clear-parquet-cache-btn")).not.toBeInTheDocument();
  });
});
