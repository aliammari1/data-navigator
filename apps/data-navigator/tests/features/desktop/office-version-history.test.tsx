import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Office Document Version History & Auto-Snapshot Restore", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      desktopFiles: [
        {
          id: "doc-test-1",
          name: "Rapport_Financier.csv",
          kind: "csv",
          size: 1024,
          createdAt: Date.now() - 3600000,
          dataUrl: "data:text/csv,Canal%2CMontant%0AWeb%2C1000",
          versionHistory: [
            {
              id: "ver-init",
              timestamp: Date.now() - 3600000,
              label: "Version initiale",
              size: 512,
              dataUrl: "data:text/csv,Canal%2CMontant%0AWeb%2C500",
            },
          ],
        },
      ],
    });
  });

  it("toggles version history drawer and displays existing versions", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "doc-test-1",
          name: "Rapport_Financier.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Canal%2CMontant%0AWeb%2C1000",
        }}
      />,
    );

    // Header region loaded
    expect(await screen.findByRole("region", { name: "Rapport_Financier" })).toBeInTheDocument();

    const historyBtn = screen.getByTestId("file-version-history-btn");
    expect(historyBtn).toBeInTheDocument();
    expect(screen.queryByTestId("file-version-history-drawer")).not.toBeInTheDocument();

    // Open drawer
    fireEvent.click(historyBtn);
    expect(screen.getByTestId("file-version-history-drawer")).toBeInTheDocument();
    expect(screen.getByText("Historique des versions")).toBeInTheDocument();
    expect(screen.getByText("Version initiale")).toBeInTheDocument();
    expect(screen.getByText("0.5 Ko")).toBeInTheDocument();
    expect(screen.getByTestId("restore-version-ver-init")).toBeInTheDocument();

    // Close drawer
    fireEvent.click(screen.getByTitle("Fermer l'historique"));
    expect(screen.queryByTestId("file-version-history-drawer")).not.toBeInTheDocument();
  });

  it("creates a manual checkpoint version with custom label", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "doc-test-1",
          name: "Rapport_Financier.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Canal%2CMontant%0AWeb%2C1000",
        }}
      />,
    );

    await screen.findByRole("region", { name: "Rapport_Financier" });
    fireEvent.click(screen.getByTestId("file-version-history-btn"));

    const input = screen.getByPlaceholderText("Nom de la version (optionnel)…");
    fireEvent.change(input, { target: { value: "Avant audit Q4" } });

    const saveBtn = screen.getByTestId("create-checkpoint-btn");
    fireEvent.click(saveBtn);

    // Verify version is added to the store and rendered
    const state = useDesktopStore.getState();
    const updatedFile = state.desktopFiles.find((f) => f.id === "doc-test-1");
    expect(updatedFile?.versionHistory?.[0].label).toBe("Avant audit Q4");
    expect(screen.getByText("Avant audit Q4")).toBeInTheDocument();
  });

  it("restores an earlier document version when clicking restore", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "doc-test-1",
          name: "Rapport_Financier.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Canal%2CMontant%0AWeb%2C1000",
        }}
      />,
    );

    await screen.findByRole("region", { name: "Rapport_Financier" });
    fireEvent.click(screen.getByTestId("file-version-history-btn"));

    const restoreBtn = screen.getByTestId("restore-version-ver-init");
    fireEvent.click(restoreBtn);

    // File in store was restored to ver-init dataUrl and size
    const state = useDesktopStore.getState();
    const restoredFile = state.desktopFiles.find((f) => f.id === "doc-test-1");
    expect(restoredFile?.dataUrl).toBe("data:text/csv,Canal%2CMontant%0AWeb%2C500");
    expect(restoredFile?.size).toBe(512);
  });

  it("renders empty state message when no versions exist yet", async () => {
    useDesktopStore.setState({
      desktopFiles: [
        {
          id: "empty-doc",
          name: "Nouveau.csv",
          kind: "csv",
          size: 100,
          createdAt: Date.now(),
          dataUrl: "data:text/csv,Col1%0AVal1",
          versionHistory: [],
        },
      ],
    });

    render(
      <OfficeFileEditor
        file={{
          id: "empty-doc",
          name: "Nouveau.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Col1%0AVal1",
        }}
      />,
    );

    await screen.findByRole("region", { name: "Nouveau" });
    fireEvent.click(screen.getByTestId("file-version-history-btn"));

    expect(screen.getByText("Aucune version archivée")).toBeInTheDocument();
  });
});
