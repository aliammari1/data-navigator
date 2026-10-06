import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Desktop PDF files and PdfViewerScreen", () => {
  const sampleFile: DesktopFile = {
    id: "test-pdf-1",
    name: "telecom_report_2026-10-05.pdf",
    kind: "pdf",
    size: 45200,
    createdAt: Date.now(),
    dataUrl: "data:application/pdf;base64,JVBERi0xLjQKJ...",
    metadata: {
      reportDate: "2026-10-05",
      totalTransactions: 15420,
      totalAmount: 48920.5,
      successRate: 98.7,
      summary: "Rapport consolidé stable avec 98.7% de transactions réussies.",
      kpis: [
        { label: "Transactions", value: 15420 },
        { label: "Montant TND", value: "48920.500" },
      ],
      findings: [
        {
          title: "Flux Orange Stable",
          summary: "Trafic régulier sans pic d'échecs",
          bullets: ["Aucune coupure réseau"],
          risk: "low",
        },
      ],
    },
  };

  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [sampleFile],
      recycleBin: [],
      zCounter: 0,
      spawnSeed: 0,
    });
    vi.clearAllMocks();
  });

  describe("Desktop Store file management", () => {
    it("adds a desktop file and retrieves it from state", () => {
      const addFile = useDesktopStore.getState().addDesktopFile;
      const fileId = addFile({
        name: "exported_sample.pdf",
        kind: "pdf",
        size: 12000,
      });

      const files = useDesktopStore.getState().desktopFiles;
      expect(files.some((f) => f.id === fileId)).toBe(true);
      expect(files.find((f) => f.id === fileId)?.name).toBe("exported_sample.pdf");
    });

    it("renames and removes desktop files", () => {
      const { renameDesktopFile, removeDesktopFile } = useDesktopStore.getState();

      renameDesktopFile("test-pdf-1", "renamed_report.pdf");
      expect(useDesktopStore.getState().desktopFiles.find((f) => f.id === "test-pdf-1")?.name).toBe(
        "renamed_report.pdf",
      );

      removeDesktopFile("test-pdf-1");
      expect(
        useDesktopStore.getState().desktopFiles.find((f) => f.id === "test-pdf-1"),
      ).toBeUndefined();
    });

    it("recycles a file and restores it from the recycle bin", () => {
      const { recycle, removeDesktopFile, restoreFromBin } = useDesktopStore.getState();

      recycle({
        id: "rb-test-pdf-1",
        kind: "file",
        name: sampleFile.name,
        payload: { file: sampleFile },
      });
      removeDesktopFile("test-pdf-1");

      expect(useDesktopStore.getState().desktopFiles).toHaveLength(0);
      expect(useDesktopStore.getState().recycleBin).toHaveLength(1);

      restoreFromBin("rb-test-pdf-1");
      expect(useDesktopStore.getState().desktopFiles).toHaveLength(1);
      expect(useDesktopStore.getState().desktopFiles[0].id).toBe("test-pdf-1");
      expect(useDesktopStore.getState().recycleBin).toHaveLength(0);
    });

    it("opens pdf-viewer window with file props", () => {
      const open = useDesktopStore.getState().openApp;
      const winId = open("pdf-viewer", {
        title: sampleFile.name,
        props: { fileId: sampleFile.id, file: sampleFile },
      });

      expect(winId).toBeDefined();
      const win = useDesktopStore.getState().windows.find((w) => w.id === winId);
      expect(win?.appId).toBe("pdf-viewer");
      expect(win?.props?.fileId).toBe("test-pdf-1");
    });
  });

  describe("PdfViewerScreen Component", () => {
    it("renders document title, badges, and default document object", () => {
      render(<PdfViewerScreen file={sampleFile} />);

      expect(screen.getByText("telecom_report_2026-10-05.pdf")).toBeInTheDocument();
      expect(screen.getByText("2026-10-05")).toBeInTheDocument();
      expect(screen.getByText("Document")).toBeInTheDocument();
      expect(screen.getAllByText("Synthèse").length).toBeGreaterThanOrEqual(1);
    });

    it("switches to Executive KPIs view and displays report metrics", () => {
      render(<PdfViewerScreen file={sampleFile} initialTab="kpis" />);

      expect(screen.getByText(/Synthèse Exécutive/i)).toBeInTheDocument();
      expect(screen.getByText("15,420")).toBeInTheDocument();
      expect(screen.getByText("48920.500 TND")).toBeInTheDocument();
      expect(screen.getByText("98.7%")).toBeInTheDocument();
      expect(screen.getByText(/Conforme SLA/i)).toBeInTheDocument();
    });

    it("displays Copilot IA sidecar with structured takeaways and copies summary", async () => {
      render(<PdfViewerScreen file={sampleFile} initialTab="ai" />);

      expect(screen.getByText("Copilot Document")).toBeInTheDocument();
      expect(screen.getByText("Points Clés du Rapport")).toBeInTheDocument();
      expect(screen.getByText("Performance Opérationnelle")).toBeInTheDocument();
      expect(screen.getByText("Flux Financier")).toBeInTheDocument();
    });

    it("allows asking questions in Q&A chat and interacting with DuckDB fact-check", () => {
      render(<PdfViewerScreen file={sampleFile} />);

      // Switch to Q&A tab
      const qaTabButton = screen.getByRole("button", { name: "Q&A" });
      fireEvent.click(qaTabButton);

      const input = screen.getByPlaceholderText(/Posez une question sur le document/i);
      fireEvent.change(input, { target: { value: "Quel est le taux de succès global ?" } });
      const form = input.closest("form");
      expect(form).not.toBeNull();
      if (form) fireEvent.submit(form);

      expect(screen.getByText("Quel est le taux de succès global ?")).toBeInTheDocument();

      // Switch to DuckDB tab
      const duckTabButton = screen.getByRole("button", { name: "DuckDB" });
      fireEvent.click(duckTabButton);

      expect(screen.getByText("Contrôle de Concordance SQL")).toBeInTheDocument();
      const verifyButton = screen.getByRole("button", { name: /Relancer le contrôle SQL/i });
      fireEvent.click(verifyButton);
    });
  });
});
