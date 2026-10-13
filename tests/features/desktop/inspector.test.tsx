import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDataStore } from "@/core/stores/data-store";
import { Inspector } from "@/features/desktop/components/inspector";
import { useSelection } from "@/features/desktop/core/context-bus";

vi.mock("@/core/queries/duckdb", () => ({
  useTablePreview: vi.fn().mockReturnValue({
    data: [
      { id: 1, amount: 150, status: "SUCCESS" },
      { id: 2, amount: 200, status: "FAILED" },
    ],
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@/features/desktop/core/context-bus", () => ({
  useSelection: vi.fn(),
}));

vi.mock("@/features/desktop/core/moudir-bridge", () => ({
  askMoudir: vi.fn(),
}));

vi.mock("@/platform/ai/provider/use-ai", () => ({
  useAI: () => ({
    generate: vi.fn().mockResolvedValue({ text: "Analyse générée" }),
  }),
}));

describe("Inspector component", () => {
  const onClose = vi.fn();
  const onToggleDockSide = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useDataStore.setState({
      datasets: [
        {
          id: "ds_1",
          name: "Ventes 2026",
          tableName: "ventes_2026",
          viewName: "ventes_2026",
          source: "upload",
          format: "csv",
          rowCount: 1000,
          colCount: 3,
          sizeBytes: 45000,
          qualityScore: 95,
          tags: [],
          description: "",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          columns: [
            { name: "id", type: "number", nullCount: 0, distinctCount: 1000, sample: [1, 2] },
            { name: "amount", type: "number", nullCount: 5, distinctCount: 350, sample: [100] },
            {
              name: "status",
              type: "string",
              nullCount: 0,
              distinctCount: 2,
              sample: ["SUCCESS"],
            },
          ],
        },
      ],
      activeDatasetId: "ds_1",
    });
  });

  it("renders empty state when there is no selection", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: null,
      id: undefined,
      label: undefined,
      meta: undefined,
    });

    render(<Inspector open onClose={onClose} />);
    expect(screen.getByText("Aucune sélection active")).toBeDefined();
    expect(screen.getByText(/Cliquez sur un jeu de données/i)).toBeDefined();
  });

  it("renders dataset identity, metrics, and tabs when a dataset is selected", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "dataset",
      id: "ds_1",
      label: "Ventes 2026",
    });

    render(
      <Inspector open onClose={onClose} dockSide="left" onToggleDockSide={onToggleDockSide} />,
    );
    expect(screen.getByText("Ventes 2026")).toBeDefined();
    expect(screen.getByText("Gauche")).toBeDefined();
    expect(screen.getByText("Aperçu")).toBeDefined();
    expect(screen.getByText("Données")).toBeDefined();
    expect(screen.getByText("Profilage")).toBeDefined();
    expect(screen.getByText("Outils")).toBeDefined();
    expect(screen.getByText("1 000")).toBeDefined(); // row count
  });

  it("switches to data preview tab and renders table rows", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "dataset",
      id: "ds_1",
      label: "Ventes 2026",
    });

    render(<Inspector open onClose={onClose} dockSide="left" />);
    fireEvent.click(screen.getByText("Données"));

    expect(screen.getByText("Aperçu direct (10 lignes)")).toBeDefined();
    expect(screen.getByText("SUCCESS")).toBeDefined();
    expect(screen.getByText("FAILED")).toBeDefined();
  });

  it("switches to profiling tab and allows filtering columns", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "dataset",
      id: "ds_1",
      label: "Ventes 2026",
    });

    render(<Inspector open onClose={onClose} dockSide="left" />);
    fireEvent.click(screen.getByText("Profilage"));

    expect(screen.getByText(/Profil des colonnes/i)).toBeDefined();
    expect(screen.getByText("amount")).toBeDefined();
    expect(screen.getByText("status")).toBeDefined();
  });

  it("switches to tools tab and renders export and Moudir actions", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "dataset",
      id: "ds_1",
      label: "Ventes 2026",
    });

    render(<Inspector open onClose={onClose} dockSide="left" />);
    fireEvent.click(screen.getByText("Outils"));

    expect(screen.getByText("Exporter CSV")).toBeDefined();
    expect(screen.getByText("Exporter JSON")).toBeDefined();
    expect(screen.getByText("Copier SQL")).toBeDefined();
    expect(screen.getByText("Analyser avec Moudir IA")).toBeDefined();
  });

  it("renders document details when a file is selected", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "file",
      id: "doc_1",
      label: "Rapport_Financier.pdf",
      meta: {
        size: 1048576,
        kind: "pdf",
      },
    });

    render(<Inspector open onClose={onClose} dockSide="left" />);
    expect(screen.getByText("Rapport_Financier.pdf")).toBeDefined();
    expect(screen.getByText("Détails du document")).toBeDefined();
    expect(screen.getByText("Ouvrir PDF")).toBeDefined();
  });

  it("calls onToggleDockSide when dock side toggle button is clicked", () => {
    vi.mocked(useSelection).mockReturnValue({
      kind: "dataset",
      id: "ds_1",
      label: "Ventes 2026",
    });

    render(
      <Inspector open onClose={onClose} dockSide="left" onToggleDockSide={onToggleDockSide} />,
    );
    const dockBtn = screen.getByLabelText("Ancrer à droite");
    fireEvent.click(dockBtn);
    expect(onToggleDockSide).toHaveBeenCalled();
  });
});
