import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { QuickLook } from "@/features/desktop/components/quick-look";
import { useContextBus } from "@/features/desktop/core/context-bus";
import FileExplorerScreen from "@/features/desktop/screens/FileExplorerScreen";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Milestone 27: Desktop Global File Search & Tagging System", () => {
  beforeEach(() => {
    useContextBus.setState({ selection: { kind: null }, crossFilter: null });
    useDesktopStore.setState({ desktopFiles: [], windows: [], recycleBin: [] });
    useDataStore.setState({ datasets: [] });
    useFoldersStore.setState({ folders: [], datasetFolderMap: {}, catalogExports: [] });
  });

  describe("Store tag operations", () => {
    it("adds tags cleanly, normalizing whitespace and '#' prefixes", () => {
      const fileId = "test-doc-1";
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: fileId,
            name: "Rapport_Financier.xlsx",
            kind: "xlsx",
            size: 15400,
            createdAt: Date.now(),
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.addFileTag(fileId, "#Finance");
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Finance"]);

      // Case-insensitive duplicate prevention
      store.addFileTag(fileId, "finance");
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Finance"]);

      // Add second tag
      store.addFileTag(fileId, " Urgent ");
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Finance", "Urgent"]);
    });

    it("removes tags correctly", () => {
      const fileId = "test-doc-2";
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: fileId,
            name: "Audit.docx",
            kind: "docx",
            size: 8200,
            createdAt: Date.now(),
            tags: ["Audit", "Sécurité", "Urgent"],
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.removeFileTag(fileId, "sécurité");
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Audit", "Urgent"]);
    });

    it("sets multiple tags at once with deduplication", () => {
      const fileId = "test-doc-3";
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: fileId,
            name: "Présentation.pptx",
            kind: "pptx",
            size: 45000,
            createdAt: Date.now(),
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.setFileTags(fileId, ["#Télécom", "Executive", "télécom", "  Q1  "]);
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual([
        "Télécom",
        "Executive",
        "Q1",
      ]);
    });
  });

  describe("FileExplorerScreen Tag Filtering & UI", () => {
    it("renders tag filter bar and filters items by tag", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "f-1",
            name: "Budget_2026.xlsx",
            kind: "xlsx",
            size: 12000,
            createdAt: Date.now(),
            tags: ["Finance"],
          },
          {
            id: "f-2",
            name: "Analyse_Canaux.pdf",
            kind: "pdf",
            size: 24000,
            createdAt: Date.now(),
            tags: ["Télécom", "Rapport"],
          },
          {
            id: "f-3",
            name: "Notes.docx",
            kind: "docx",
            size: 5000,
            createdAt: Date.now(),
            tags: ["Urgent"],
          },
        ],
      });

      render(<FileExplorerScreen />);

      // Tag filter bar is present
      const tagsBar = screen.getByTestId("desktop-file-tags-bar");
      expect(tagsBar).toBeDefined();

      // All 3 files present initially in list view
      expect(screen.getByText("Budget_2026.xlsx")).toBeDefined();
      expect(screen.getByText("Analyse_Canaux.pdf")).toBeDefined();
      expect(screen.getByText("Notes.docx")).toBeDefined();

      // Click on "Finance" tag filter
      const financeTagBtn = screen.getByTestId("tag-filter-finance");
      fireEvent.click(financeTagBtn);

      // Only Budget_2026.xlsx remains
      expect(screen.getByText("Budget_2026.xlsx")).toBeDefined();
      expect(screen.queryByText("Analyse_Canaux.pdf")).toBeNull();
      expect(screen.queryByText("Notes.docx")).toBeNull();

      // Click "Tous" to reset tag filter
      fireEvent.click(screen.getByTestId("tag-filter-all"));
      expect(screen.getByText("Budget_2026.xlsx")).toBeDefined();
      expect(screen.getByText("Analyse_Canaux.pdf")).toBeDefined();
    });

    it("searches files by tag keyword in global search input", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "f-telecom",
            name: "DailyTransactions_Report.pdf",
            kind: "pdf",
            size: 35000,
            createdAt: Date.now(),
            tags: ["Télécom"],
          },
          {
            id: "f-other",
            name: "Facture.xlsx",
            kind: "xlsx",
            size: 11000,
            createdAt: Date.now(),
            tags: ["Comptabilité"],
          },
        ],
      });

      render(<FileExplorerScreen />);

      const searchInput = screen.getByLabelText("Rechercher des fichiers");
      fireEvent.change(searchInput, { target: { value: "télécom" } });

      // DailyTransactions_Report matched via its tag
      expect(screen.getByText("DailyTransactions_Report.pdf")).toBeDefined();
      expect(screen.queryByText("Facture.xlsx")).toBeNull();
    });

    it("allows adding and removing tags dynamically from table rows", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "f-dynamic",
            name: "Revue_Mensuelle.docx",
            kind: "docx",
            size: 18000,
            createdAt: Date.now(),
            tags: ["Rapport"],
          },
        ],
      });

      render(<FileExplorerScreen />);

      // Verify initial tag pill in item tags container
      const itemTagsContainer = screen.getByTestId("item-tags-f-dynamic");
      expect(itemTagsContainer.textContent).toContain("#Rapport");

      // Click + button to open tag input
      const addBtn = screen.getByTestId("add-tag-btn-f-dynamic");
      fireEvent.click(addBtn);

      // Input box appears
      const tagInput = screen.getByTestId("tag-input-f-dynamic");
      fireEvent.change(tagInput, { target: { value: "Q3-Final" } });
      fireEvent.click(screen.getByTestId("confirm-tag-btn-f-dynamic"));

      // Tag should now be in desktop store
      expect(useDesktopStore.getState().desktopFiles[0].tags).toContain("Q3-Final");

      // Now remove the first tag
      const removeBtn = screen.getByTestId("remove-tag-Rapport-f-dynamic");
      fireEvent.click(removeBtn);
      expect(useDesktopStore.getState().desktopFiles[0].tags).not.toContain("Rapport");
      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Q3-Final"]);
    });
  });

  describe("QuickLook Tag Display", () => {
    it("displays tag pills in QuickLook header", () => {
      const file = {
        id: "f-ql-1",
        name: "KPI_Summary.pdf",
        kind: "pdf" as const,
        size: 50000,
        createdAt: Date.now(),
        tags: ["Telecom", "Executive"],
      };

      useDesktopStore.setState({ desktopFiles: [file] });
      useContextBus.setState({
        selection: { kind: "file", id: file.id, label: file.name },
        crossFilter: null,
      });

      render(<QuickLook />);

      // Open QuickLook with Space
      fireEvent.keyDown(window, { code: "Space", key: " " });

      expect(screen.getByTestId("quicklook-file-tags")).toBeDefined();
      expect(screen.getByTestId("quicklook-tag-Telecom")).toBeDefined();
      expect(screen.getByTestId("quicklook-tag-Executive")).toBeDefined();
    });
  });
});
