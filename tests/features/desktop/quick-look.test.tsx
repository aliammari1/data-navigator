import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { QuickLook } from "@/features/desktop/components/quick-look";
import { useContextBus } from "@/features/desktop/core/context-bus";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop QuickLook (Spacebar preview)", () => {
  beforeEach(() => {
    useContextBus.setState({ selection: { kind: null }, crossFilter: null });
    useDesktopStore.setState({ desktopFiles: [], windows: [] });
    useDataStore.setState({ datasets: [] });
    useFoldersStore.setState({ folders: [], datasetFolderMap: {} });
  });

  it("opens file preview when a file is selected and Spacebar is pressed", async () => {
    const file = {
      id: "file-test-1",
      name: "Rapport_Performance_Q1.pdf",
      kind: "pdf" as const,
      size: 1024 * 350, // 350 Ko
      createdAt: Date.now(),
      metadata: {
        summary: "Analyse globale des flux transactionnels et des performances des canaux.",
        kpis: [
          { label: "Montant Total", value: "4 250 000 TND" },
          { label: "Transactions", value: "128 400" },
        ],
        findings: [
          {
            title: "Hausse des recharges",
            summary: "Le canal digital enregistre une croissance de +22%.",
            bullets: [],
            risk: "low" as const,
          },
        ],
      },
    };

    useDesktopStore.setState({ desktopFiles: [file] });
    useContextBus.setState({
      selection: {
        kind: "file",
        id: file.id,
        label: file.name,
      },
      crossFilter: null,
    });

    render(<QuickLook />);

    // Initially closed
    expect(screen.queryByRole("dialog", { name: "Aperçu rapide" })).toBeNull();

    // Press Spacebar
    fireEvent.keyDown(window, { code: "Space", key: " " });

    // Dialog appears
    const dialog = screen.getByRole("dialog", { name: "Aperçu rapide" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Rapport_Performance_Q1.pdf")).toBeInTheDocument();
    expect(screen.getByText("350.0 Ko")).toBeInTheDocument();
    expect(screen.getByText(/Analyse globale des flux transactionnels/i)).toBeInTheDocument();
    expect(screen.getByText("4 250 000 TND")).toBeInTheDocument();
    expect(screen.getByText("Hausse des recharges")).toBeInTheDocument();

    // Pressing Escape closes it
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Aperçu rapide" })).toBeNull();
    });
  });

  it("opens preview via custom event desktop:quick-look-open", () => {
    const file = {
      id: "file-test-2",
      name: "Donnees_Transactions.csv",
      kind: "csv" as const,
      size: 1024 * 1024 * 2.5, // 2.5 Mo
      createdAt: Date.now(),
    };

    useDesktopStore.setState({ desktopFiles: [file] });
    useContextBus.setState({
      selection: {
        kind: "file",
        id: file.id,
        label: file.name,
      },
      crossFilter: null,
    });

    render(<QuickLook />);

    // Fire custom event
    fireEvent(window, new CustomEvent("desktop:quick-look-open"));

    expect(screen.getByRole("dialog", { name: "Aperçu rapide" })).toBeInTheDocument();
    expect(screen.getByText("Donnees_Transactions.csv")).toBeInTheDocument();
    expect(screen.getByText("2.5 Mo")).toBeInTheDocument();
  });

  it("handles Ouvrir button click to launch document editor or viewer", async () => {
    const file = {
      id: "file-test-pdf",
      name: "Bilan.pdf",
      kind: "pdf" as const,
      size: 50000,
      createdAt: Date.now(),
    };

    useDesktopStore.setState({ desktopFiles: [file] });
    useContextBus.setState({
      selection: {
        kind: "file",
        id: file.id,
        label: file.name,
      },
      crossFilter: null,
    });

    render(<QuickLook />);
    fireEvent.keyDown(window, { code: "Space", key: " " });

    const openBtn = screen.getByRole("button", { name: "Ouvrir" });
    fireEvent.click(openBtn);

    // Dialog closes and window opened
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Aperçu rapide" })).toBeNull();
    });
    const windows = useDesktopStore.getState().windows;
    expect(windows.some((w) => w.appId === "pdf-viewer" && w.title === "Bilan.pdf")).toBe(true);
  });
});
