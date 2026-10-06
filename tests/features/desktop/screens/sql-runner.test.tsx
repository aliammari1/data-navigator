import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDataStore } from "@/core/stores/data-store";
import { SqlRunnerScreen } from "@/features/desktop/screens/SqlRunnerScreen";
import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";

vi.mock("@/platform/duckdb/duckdb", () => ({
  runReadOnlyQuery: vi.fn(),
}));

vi.mock("@/features/desktop/core/moudir-bridge", () => ({
  askMoudir: vi.fn(),
}));

describe("SqlRunnerScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useDataStore.setState({
      datasets: [
        {
          id: "ds_transactions",
          name: "transactions",
          tableName: "transactions",
          viewName: "transactions",
          format: "csv",
          rowCount: 500,
          colCount: 3,
          sizeBytes: 12000,
          columns: [
            { name: "id", type: "BIGINT", nullCount: 0, distinctCount: 500, sample: [1] },
            { name: "amount", type: "DOUBLE", nullCount: 0, distinctCount: 200, sample: [50] },
          ],
        },
      ],
      activeDatasetId: "ds_transactions",
    });

    vi.mocked(runReadOnlyQuery).mockResolvedValue([
      { id: 1, amount: 99.5 },
      { id: 2, amount: 150.0 },
    ]);
  });

  it("renders editor, table selector, and presets", async () => {
    render(<SqlRunnerScreen />);
    expect(screen.getByText("Table source :")).toBeDefined();
    expect(screen.getByText("Exécuter")).toBeDefined();
    expect(screen.getByText("Aperçu (25 lignes)")).toBeDefined();
    expect(screen.getByText("Comptage total")).toBeDefined();

    await waitFor(() => {
      expect(runReadOnlyQuery).toHaveBeenCalled();
    });
  });

  it("executes query and displays results table with metrics", async () => {
    render(<SqlRunnerScreen initialQuery='SELECT * FROM "transactions" LIMIT 10;' />);

    const runBtn = screen.getByText("Exécuter");
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(screen.getByText("99.5")).toBeDefined();
      expect(screen.getByText("150")).toBeDefined();
      expect(screen.getByText(/ligne\(s\) retournée\(s\)/)).toBeDefined();
    });
  });

  it("updates query when a preset is clicked", async () => {
    render(<SqlRunnerScreen />);
    const countBtn = screen.getByText("Comptage total");
    fireEvent.click(countBtn);

    const textarea = screen.getByPlaceholderText(
      /Écrivez votre requête SQL/i,
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe('SELECT COUNT(*) AS total_lignes FROM "transactions";');
  });

  it("handles query execution failure gracefully", async () => {
    vi.mocked(runReadOnlyQuery).mockRejectedValueOnce(new Error("Table not found: fake_table"));

    render(<SqlRunnerScreen initialQuery="SELECT * FROM fake_table;" />);
    const runBtn = screen.getByText("Exécuter");
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(screen.getByText("Échec de la requête SQL")).toBeDefined();
      expect(screen.getByText(/Table not found: fake_table/i)).toBeDefined();
    });
  });
});
