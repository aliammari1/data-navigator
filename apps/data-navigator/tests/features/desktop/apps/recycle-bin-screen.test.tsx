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
  useDesktopStore.setState({ recycleBin: [], desktopFiles: [] });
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

  it("filters items using the search input", () => {
    useDesktopStore.getState().recycle({
      id: "item-1",
      kind: "file",
      name: "Rapport_Telecom_2026.docx",
      payload: {
        file: {
          id: "f1",
          name: "Rapport_Telecom_2026.docx",
          kind: "docx",
          size: 2048,
          createdAt: Date.now(),
        },
      },
    });
    useDesktopStore.getState().recycle({
      id: "item-2",
      kind: "file",
      name: "Facture_Avril.xlsx",
      payload: {
        file: {
          id: "f2",
          name: "Facture_Avril.xlsx",
          kind: "xlsx",
          size: 4096,
          createdAt: Date.now(),
        },
      },
    });

    render(<RecycleBinScreen />);

    expect(screen.getByText("Rapport_Telecom_2026.docx")).toBeInTheDocument();
    expect(screen.getByText("Facture_Avril.xlsx")).toBeInTheDocument();

    const searchInput = screen.getByTestId("recycle-bin-search-input");
    fireEvent.change(searchInput, { target: { value: "Telecom" } });

    expect(screen.getByText("Rapport_Telecom_2026.docx")).toBeInTheDocument();
    expect(screen.queryByText("Facture_Avril.xlsx")).not.toBeInTheDocument();

    // Clear search
    fireEvent.change(searchInput, { target: { value: "" } });
    expect(screen.getByText("Facture_Avril.xlsx")).toBeInTheDocument();
  });

  it("filters items by kind tabs (Tous, Fichiers, Dossiers, Données)", () => {
    useDesktopStore.getState().recycle({
      id: "f-1",
      kind: "file",
      name: "Doc.pdf",
      payload: {
        file: { id: "f-1", name: "Doc.pdf", kind: "pdf", size: 100, createdAt: Date.now() },
      },
    });
    useDesktopStore.getState().recycle({
      id: "d-1",
      kind: "folder",
      name: "Archives 2025",
      payload: { folder: { id: "d-1", name: "Archives 2025" } },
    });

    render(<RecycleBinScreen />);

    expect(screen.getByText("Doc.pdf")).toBeInTheDocument();
    expect(screen.getByText("Archives 2025")).toBeInTheDocument();

    // Click on "Fichiers" tab
    fireEvent.click(screen.getByTestId("recycle-filter-file"));
    expect(screen.getByText("Doc.pdf")).toBeInTheDocument();
    expect(screen.queryByText("Archives 2025")).not.toBeInTheDocument();

    // Click on "Dossiers" tab
    fireEvent.click(screen.getByTestId("recycle-filter-folder"));
    expect(screen.queryByText("Doc.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("Archives 2025")).toBeInTheDocument();

    // Back to "Tous"
    fireEvent.click(screen.getByTestId("recycle-filter-all"));
    expect(screen.getByText("Doc.pdf")).toBeInTheDocument();
    expect(screen.getByText("Archives 2025")).toBeInTheDocument();
  });

  it("restores all items at once with the Restaurer tout button", () => {
    const file1 = {
      id: "f1",
      name: "Doc1.pdf",
      kind: "pdf" as const,
      size: 50,
      createdAt: Date.now(),
    };
    const file2 = {
      id: "f2",
      name: "Doc2.csv",
      kind: "csv" as const,
      size: 100,
      createdAt: Date.now(),
    };

    useDesktopStore.getState().recycle({
      id: "rb-1",
      kind: "file",
      name: file1.name,
      payload: { file: file1 },
    });
    useDesktopStore.getState().recycle({
      id: "rb-2",
      kind: "file",
      name: file2.name,
      payload: { file: file2 },
    });

    render(<RecycleBinScreen />);

    const restoreAllBtn = screen.getByTestId("restore-all-btn");
    expect(restoreAllBtn).toHaveTextContent("Restaurer tout (2)");
    fireEvent.click(restoreAllBtn);

    expect(useDesktopStore.getState().desktopFiles).toHaveLength(2);
    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(screen.getByText("La corbeille est vide")).toBeInTheDocument();
  });

  it("requires confirmation to empty the recycle bin", () => {
    useDesktopStore.getState().recycle({
      id: "item-del",
      kind: "file",
      name: "ToDelete.txt",
      payload: {
        file: {
          id: "d1",
          name: "ToDelete.txt",
          kind: "csv" as const,
          size: 10,
          createdAt: Date.now(),
        },
      },
    });

    render(<RecycleBinScreen />);

    // Click "Vider la corbeille"
    fireEvent.click(screen.getByTestId("empty-bin-btn"));

    // Confirmation banner appears
    const confirmDialog = screen.getByTestId("empty-bin-confirm-dialog");
    expect(confirmDialog).toBeInTheDocument();
    expect(confirmDialog).toHaveTextContent("Confirmer la suppression définitive de 1 élément ?");

    // Click "Annuler"
    fireEvent.click(screen.getByTestId("cancel-empty-bin-btn"));
    expect(screen.queryByTestId("empty-bin-confirm-dialog")).not.toBeInTheDocument();
    expect(useDesktopStore.getState().recycleBin).toHaveLength(1);

    // Click "Vider la corbeille" again, then confirm
    fireEvent.click(screen.getByTestId("empty-bin-btn"));
    fireEvent.click(screen.getByTestId("confirm-empty-bin-btn"));

    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(screen.getByText("La corbeille est vide")).toBeInTheDocument();
  });

  it("safely purges an individual item via purge-item button", () => {
    useDesktopStore.getState().recycle({
      id: "purge-me",
      kind: "file",
      name: "Old.pdf",
      payload: {
        file: { id: "p1", name: "Old.pdf", kind: "pdf" as const, size: 10, createdAt: Date.now() },
      },
    });

    render(<RecycleBinScreen />);

    const purgeBtn = screen.getByTestId("purge-item-purge-me");
    fireEvent.click(purgeBtn);

    expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    expect(screen.getByText("La corbeille est vide")).toBeInTheDocument();
  });
});
