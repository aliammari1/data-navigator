import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import MoudirChatScreen from "@/features/data-formulator/screens/MoudirChatScreen";
import { useMoudirChatStore } from "@/features/data-formulator/store/moudir-chat-store";
import { resolveCommands } from "@/features/desktop/core/commands";
import {
  type DesktopDragPayload,
  WINDOW_DROP_EVENT,
  type WindowDropDetail,
} from "@/features/desktop/core/dnd";
import { WindowProvider } from "@/features/desktop/core/menu/window-context";
import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";
import FoldersScreen from "@/features/folders/screens/FoldersScreen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("Moudir Cross-Linking and DnD User Journey", () => {
  const samplePdf1: DesktopFile = {
    id: "pdf-file-1",
    name: "rapport_octobre.pdf",
    kind: "pdf",
    size: 32000,
    createdAt: Date.now(),
    dataUrl: "data:application/pdf;base64,sample1",
    metadata: {
      reportDate: "2026-10-01",
      totalTransactions: 12000,
      totalAmount: 35000,
      successRate: 99.1,
      summary: "Synthèse octobre",
    },
  };

  const samplePdf2: DesktopFile = {
    id: "pdf-file-2",
    name: "rapport_novembre.pdf",
    kind: "pdf",
    size: 45000,
    createdAt: Date.now(),
    dataUrl: "data:application/pdf;base64,sample2",
    metadata: {
      reportDate: "2026-11-01",
      totalTransactions: 18000,
      totalAmount: 52000,
      successRate: 98.4,
      summary: "Synthèse novembre",
    },
  };

  beforeEach(() => {
    useMoudirChatStore.getState().setPendingPrompt(null);
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [samplePdf1, samplePdf2],
      recycleBin: [],
      zCounter: 0,
      spawnSeed: 0,
    });
  });

  describe("Spotlight to Moudir Direct Routing", () => {
    it("ranks Moudir at score 5000 (#1) for natural question queries", () => {
      const results = resolveCommands("quel est le churn moyen ?");
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(5000);
      expect(results[0].title).toBe("Demander à Moudir : « quel est le churn moyen ? »");
    });

    it("ranks Moudir at score 5000 (#1) for queries starting with question words", () => {
      const results = resolveCommands("combien de clients ont résilié");
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(5000);
    });

    it("recognizes explicit moudir: prefix, cleans the prompt, and ranks #1", () => {
      const results = resolveCommands("moudir: analyse les ventes télécom");
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(15000);
      expect(results[0].title).toBe("Demander à Moudir : « analyse les ventes télécom »");
    });

    it("recognizes @moudir prefix, cleans the prompt, and ranks highest with score 15000", () => {
      const results = resolveCommands("@moudir quel est le taux de churn ?");
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(15000);
      expect(results[0].title).toBe("Demander à Moudir : « quel est le taux de churn ? »");
    });

    it("recognizes /moudir prefix, cleans the prompt, and ranks highest with score 15000", () => {
      const results = resolveCommands("/moudir top 5 canaux");
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(15000);
      expect(results[0].title).toBe("Demander à Moudir : « top 5 canaux »");
    });

    it("boosts Moudir for data keywords like churn to score 5000 (#1)", () => {
      const results = resolveCommands("churn");
      expect(results[0].id).toBe("moudir");
      expect(results[0].score).toBe(5000);
    });

    it("provides moudir-compose command which launches Moudir with autoSend: false", () => {
      const mockOpenApp = vi.fn();
      const results = resolveCommands("préparer le bilan", { openApp: mockOpenApp });
      const composeCmd = results.find((r) => r.id === "moudir-compose");
      expect(composeCmd).toBeDefined();
      expect(composeCmd?.title).toBe("Rédiger dans Moudir : « préparer le bilan »");

      composeCmd?.run();
      expect(mockOpenApp).toHaveBeenCalledWith("moudir-chat", {
        props: { initialPrompt: "préparer le bilan", autoSend: false },
      });
    });

    it("passes openApp handler to bridge when run() is executed", () => {
      const mockOpenApp = vi.fn();
      const results = resolveCommands("analyse le revenu", { openApp: mockOpenApp });
      const moudirCmd = results.find((r) => r.id === "moudir");
      expect(moudirCmd).toBeDefined();

      moudirCmd?.run();
      expect(mockOpenApp).toHaveBeenCalledWith("moudir-chat", {
        props: { initialPrompt: "analyse le revenu" },
      });
    });
  });

  describe("SingleInstance window props update in openApp", () => {
    it("updates window props when opening an already open singleInstance app", () => {
      const winId1 = useDesktopStore.getState().openApp("moudir-chat", {
        props: { initialPrompt: "Première question" },
      });
      expect(winId1).toBeDefined();

      let win = useDesktopStore.getState().windows.find((w) => w.id === winId1);
      expect(win?.props?.initialPrompt).toBe("Première question");

      // Now call openApp on the same single-instance app with a second prompt
      const winId2 = useDesktopStore.getState().openApp("moudir-chat", {
        props: { initialPrompt: "Deuxième question depuis Spotlight" },
      });
      expect(winId2).toBe(winId1);

      win = useDesktopStore.getState().windows.find((w) => w.id === winId1);
      expect(win?.props?.initialPrompt).toBe("Deuxième question depuis Spotlight");
    });
  });

  describe("PdfViewerScreen cross-window DnD file switching", () => {
    it("renders initial file and switches when a new file is dropped via WINDOW_DROP_EVENT", async () => {
      render(<PdfViewerScreen fileId="pdf-file-1" />);
      expect(screen.getByText("rapport_octobre.pdf")).toBeDefined();

      // Dispatch WINDOW_DROP_EVENT for pdf-viewer with the second PDF file
      const payload: DesktopDragPayload = {
        kind: "file",
        id: "pdf-file-2",
        label: "rapport_novembre.pdf",
        meta: { file: samplePdf2 },
      };

      const dropEvent = new CustomEvent<WindowDropDetail>(WINDOW_DROP_EVENT, {
        detail: {
          appId: "pdf-viewer",
          payload,
        },
      });

      act(() => {
        window.dispatchEvent(dropEvent);
      });

      // Verify viewer updated to show the dropped file
      expect(await screen.findByText("rapport_novembre.pdf")).toBeDefined();
    });

    it("handles dragover and dragleave states visually", () => {
      const { container } = render(<PdfViewerScreen fileId="pdf-file-1" />);
      const rootDiv = container.firstChild as HTMLElement;

      fireEvent.dragEnter(rootDiv);
      expect(screen.getByText("Déposer un document PDF à ouvrir")).toBeDefined();

      fireEvent.dragLeave(rootDiv);
      expect(screen.queryByText("Déposer un document PDF à ouvrir")).toBeNull();
    });
  });

  describe("MoudirChatScreen cross-window DnD and attachments", () => {
    it("handles dropped desktop file and dispatches prefill with attached file", () => {
      const prefillSpy = vi.fn();
      window.addEventListener("moudir-chat:prefill-composer", (e) => {
        prefillSpy((e as CustomEvent).detail);
      });

      render(
        <TooltipProvider>
          <WindowProvider windowId="moudir-win-1" appId="moudir-chat">
            <MoudirChatScreen />
          </WindowProvider>
        </TooltipProvider>,
      );

      const payload: DesktopDragPayload = {
        kind: "file",
        id: "pdf-file-1",
        label: "rapport_octobre.pdf",
        meta: { file: samplePdf1 },
      };

      act(() => {
        window.dispatchEvent(
          new CustomEvent<WindowDropDetail>(WINDOW_DROP_EVENT, {
            detail: {
              windowId: "moudir-win-1",
              appId: "moudir-chat",
              payload,
            },
          }),
        );
      });

      expect(prefillSpy).toHaveBeenCalled();
      const lastCall = prefillSpy.mock.calls[prefillSpy.mock.calls.length - 1][0];
      expect(lastCall.text).toContain("rapport_octobre.pdf");
      expect(lastCall.file?.name).toBe("rapport_octobre.pdf");
    });

    it("handles dropped dataset, links active dataset and prefills composer", () => {
      const prefillSpy = vi.fn();
      window.addEventListener("moudir-chat:prefill-composer", (e) => {
        prefillSpy((e as CustomEvent).detail);
      });

      render(
        <TooltipProvider>
          <WindowProvider windowId="moudir-win-1" appId="moudir-chat">
            <MoudirChatScreen />
          </WindowProvider>
        </TooltipProvider>,
      );

      const payload: DesktopDragPayload = {
        kind: "dataset",
        id: "dataset-telecom-churn",
        label: "Clients Télécom",
      };

      act(() => {
        window.dispatchEvent(
          new CustomEvent<WindowDropDetail>(WINDOW_DROP_EVENT, {
            detail: {
              windowId: "moudir-win-1",
              appId: "moudir-chat",
              payload,
            },
          }),
        );
      });

      expect(useDataStore.getState().activeDatasetId).toBe("dataset-telecom-churn");
      expect(prefillSpy).toHaveBeenCalled();
      const lastCall = prefillSpy.mock.calls[prefillSpy.mock.calls.length - 1][0];
      expect(lastCall.text).toContain("Clients Télécom");
      expect(lastCall.file).toBeDefined();
      expect(lastCall.file.id).toBe("dataset-telecom-churn");
    });
  });

  describe("FoldersScreen cross-window DnD dataset moving", () => {
    it("moves dropped dataset into current folder on WINDOW_DROP_EVENT", async () => {
      useFoldersStore.setState({
        folders: [
          {
            id: "folder-fin",
            name: "Finances",
            parentId: "root",
            starred: false,
            color: "blue",
            createdAt: new Date().toISOString(),
          },
        ],
        datasetFolderMap: {},
      });

      render(
        <WindowProvider windowId="folders-win-1" appId="folders">
          <FoldersScreen initialFolderId="folder-fin" />
        </WindowProvider>,
      );

      const payload: DesktopDragPayload = {
        kind: "dataset",
        id: "ds-ca-2026",
        label: "Chiffre d'affaires 2026",
      };

      act(() => {
        window.dispatchEvent(
          new CustomEvent<WindowDropDetail>(WINDOW_DROP_EVENT, {
            detail: {
              windowId: "folders-win-1",
              appId: "folders",
              payload,
            },
          }),
        );
      });

      expect(useFoldersStore.getState().datasetFolderMap["ds-ca-2026"]).toBe("folder-fin");
    });
  });
});
