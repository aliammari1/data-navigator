import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { type Dataset, useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import RecycleBinScreen from "@/features/desktop/apps/RecycleBinScreen";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

const dataset: Dataset = {
  id: "ds_restore_test",
  name: "Telecom.csv",
  tableName: "ds_restore_test",
  viewName: "ds_restore_test",
  source: "upload",
  format: "csv",
  rowCount: 0,
  colCount: 0,
  sizeBytes: 0,
  columns: [],
  tags: [],
  description: "",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  qualityScore: 0,
};

beforeEach(() => {
  useDataStore.setState({ datasets: [], activeDatasetId: null, loadedTableNames: [] });
  useFoldersStore.setState({ folders: [], datasetFolderMap: {}, starredDatasets: [] });
  useDesktopStore.setState({ recycleBin: [] });
});

describe("RecycleBinScreen restore", () => {
  it("returns a deleted dataset to the UI catalog and removes it from the bin", () => {
    useDesktopStore.getState().recycle({
      id: "rb-ds-restore-test",
      kind: "dataset",
      name: dataset.name,
      payload: { dataset },
    });
    render(<RecycleBinScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Restaurer" }));

    expect(useDataStore.getState().datasets).toContainEqual(
      expect.objectContaining({ id: dataset.id }),
    );
    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(screen.getByText("La corbeille est vide")).toBeInTheDocument();
  });

  it("keeps an invalid item in the bin instead of silently losing it", () => {
    useDesktopStore.getState().recycle({
      id: "rb-ds-invalid",
      kind: "dataset",
      name: "Broken.csv",
      payload: {},
    });
    render(<RecycleBinScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Restaurer" }));

    expect(useDesktopStore.getState().recycleBin).toHaveLength(1);
    expect(useDataStore.getState().datasets).toHaveLength(0);
  });

  it("returns a deleted file to desktopFiles and removes it from the bin", () => {
    const file = {
      id: "file-test-1",
      name: "report.pdf",
      kind: "pdf" as const,
      size: 1024,
      createdAt: Date.now(),
    };
    useDesktopStore.getState().recycle({
      id: "rb-file-test-1",
      kind: "file",
      name: file.name,
      payload: { file },
    });
    render(<RecycleBinScreen />);

    expect(screen.getByText("Fichier · supprimé", { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Restaurer" }));

    expect(useDesktopStore.getState().desktopFiles).toContainEqual(
      expect.objectContaining({ id: file.id }),
    );
    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(screen.getByText("La corbeille est vide")).toBeInTheDocument();
  });
});
