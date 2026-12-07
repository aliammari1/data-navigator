import { useContextBus } from "@dn/desktop/context-bus";
import { getTagColorClass } from "@dn/desktop/file-explorer";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { FileExplorerScreen } from "@/adapters/desktop/desktop-apps";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";

describe("Milestone 42: Desktop Global File Tags Manager & Quick Filter Bar", () => {
  beforeEach(() => {
    useContextBus.setState({ selection: { kind: null }, crossFilter: null });
    useDesktopStore.setState({ desktopFiles: [], windows: [], recycleBin: [] });
    useDataStore.setState({ datasets: [] });
    useFoldersStore.setState({ folders: [], datasetFolderMap: {}, catalogExports: [] });
  });

  describe("getTagColorClass utility", () => {
    it("returns semantic color styles for known categories and default for others", () => {
      const urgent = getTagColorClass("Urgent");
      expect(urgent.dot).toContain("bg-rose-500");
      expect(urgent.badge).toContain("text-rose-600");

      const finance = getTagColorClass("#Finance");
      expect(finance.dot).toContain("bg-emerald-500");
      expect(finance.badge).toContain("text-emerald-600");

      const telecom = getTagColorClass("Télécom");
      expect(telecom.dot).toContain("bg-blue-500");
      expect(telecom.badge).toContain("text-blue-600");

      const archive = getTagColorClass("archive");
      expect(archive.dot).toContain("bg-slate-500");
      expect(archive.badge).toContain("text-slate-600");

      const custom = getTagColorClass("customTag");
      expect(custom.badge).toContain("bg-muted");
    });
  });

  describe("Store global tag operations", () => {
    it("renames tags globally across all desktop files", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "file-1",
            name: "Doc1.xlsx",
            kind: "xlsx",
            size: 1000,
            createdAt: Date.now(),
            tags: ["OldTag", "OtherTag"],
          },
          {
            id: "file-2",
            name: "Doc2.docx",
            kind: "docx",
            size: 2000,
            createdAt: Date.now(),
            tags: ["oldtag"],
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.renameTagGlobally("oldtag", "NewTag");

      const files = useDesktopStore.getState().desktopFiles;
      expect(files[0].tags).toEqual(["NewTag", "OtherTag"]);
      expect(files[1].tags).toEqual(["NewTag"]);
    });

    it("deletes a tag globally across all desktop files", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "file-1",
            name: "Doc1.xlsx",
            kind: "xlsx",
            size: 1000,
            createdAt: Date.now(),
            tags: ["TagToDelete", "KeepTag"],
          },
          {
            id: "file-2",
            name: "Doc2.docx",
            kind: "docx",
            size: 2000,
            createdAt: Date.now(),
            tags: ["tagtodelete"],
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.deleteTagGlobally("TagToDelete");

      const files = useDesktopStore.getState().desktopFiles;
      expect(files[0].tags).toEqual(["KeepTag"]);
      expect(files[1].tags).toEqual([]);
    });

    it("batches tags across multiple files", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "f-1",
            name: "Doc1.xlsx",
            kind: "xlsx",
            size: 1000,
            createdAt: Date.now(),
          },
          {
            id: "f-2",
            name: "Doc2.docx",
            kind: "docx",
            size: 2000,
            createdAt: Date.now(),
          },
        ],
      });

      const store = useDesktopStore.getState();
      store.batchSetFileTags(["f-1", "f-2"], ["#Batch", "Common"]);

      const files = useDesktopStore.getState().desktopFiles;
      expect(files[0].tags).toEqual(["Batch", "Common"]);
      expect(files[1].tags).toEqual(["Batch", "Common"]);
    });
  });

  describe("Tags Manager Modal & Quick Presets in File Explorer", () => {
    it("opens and closes Tags Manager modal via header button", () => {
      render(<FileExplorerScreen />);

      const openBtn = screen.getByTestId("open-tags-manager-btn");
      expect(openBtn).toBeInTheDocument();
      expect(openBtn).toHaveTextContent(/Gérer les tags/i);

      // Modal initially closed
      expect(screen.queryByTestId("tags-manager-modal")).not.toBeInTheDocument();

      // Open modal
      fireEvent.click(openBtn);
      expect(screen.getByTestId("tags-manager-modal")).toBeInTheDocument();
      expect(screen.getByText("Gestionnaire Global de Tags")).toBeInTheDocument();

      // Close modal
      fireEvent.click(screen.getByTestId("close-tags-manager-btn"));
      expect(screen.queryByTestId("tags-manager-modal")).not.toBeInTheDocument();
    });

    it("allows assigning tags to files via Tag Manager modal", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "target-file-1",
            name: "Budget_Trimestriel.xlsx",
            kind: "xlsx",
            size: 14000,
            createdAt: Date.now(),
            tags: [],
          },
        ],
      });

      render(<FileExplorerScreen />);

      fireEvent.click(screen.getByTestId("open-tags-manager-btn"));

      const tagInput = screen.getByTestId("tag-manager-new-tag-input");
      fireEvent.change(tagInput, { target: { value: "Comptabilité" } });
      fireEvent.click(screen.getByTestId("tag-manager-add-tag-btn"));

      expect(useDesktopStore.getState().desktopFiles[0].tags).toContain("Comptabilité");
    });

    it("allows 1-click quick preset tag assignment from modal", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "target-file-2",
            name: "Incident_Reseau.docx",
            kind: "docx",
            size: 8000,
            createdAt: Date.now(),
            tags: [],
          },
        ],
      });

      render(<FileExplorerScreen />);

      fireEvent.click(screen.getByTestId("open-tags-manager-btn"));

      // Click quick preset #Urgent
      const urgentPreset = screen.getByTestId("quick-add-preset-urgent");
      fireEvent.click(urgentPreset);

      expect(useDesktopStore.getState().desktopFiles[0].tags).toContain("Urgent");
    });

    it("allows renaming and deleting tags directly in the modal global list", () => {
      useDesktopStore.setState({
        desktopFiles: [
          {
            id: "target-file-3",
            name: "Rapport_NOC.pdf",
            kind: "pdf",
            size: 25000,
            createdAt: Date.now(),
            tags: ["Télécom"],
          },
        ],
      });

      render(<FileExplorerScreen />);

      fireEvent.click(screen.getByTestId("open-tags-manager-btn"));

      // Click rename on Télécom
      const renameBtn = screen.getByTestId("rename-tag-btn-télécom");
      fireEvent.click(renameBtn);

      const renameInput = screen.getByTestId("rename-tag-input-télécom");
      fireEvent.change(renameInput, { target: { value: "Telecom-Core" } });
      fireEvent.click(screen.getByTestId("save-rename-tag-btn-télécom"));

      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual(["Telecom-Core"]);

      // Now delete the tag
      const deleteBtn = screen.getByTestId("delete-tag-btn-telecom-core");
      fireEvent.click(deleteBtn);

      expect(useDesktopStore.getState().desktopFiles[0].tags).toEqual([]);
    });
  });
});
