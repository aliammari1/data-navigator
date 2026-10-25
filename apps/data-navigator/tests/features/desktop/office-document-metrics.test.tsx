import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";

describe("Milestone 29: Office Document Word Count, Character Count & Reading Time Tracker", () => {
  describe("Word Document Metrics (WordEditingWorkspace)", () => {
    const blocks: ReadingBlock[] = [
      {
        file: "word/document.xml",
        index: 0,
        label: "Titre Document",
        text: "Rapport Annuel Télécom 2026",
        page: 1,
        heading: true,
      },
      {
        file: "word/document.xml",
        index: 1,
        label: "Paragraphe 1",
        text: "Ce document présente les résultats opérationnels détaillés des canaux de distribution et la performance des flux monétiques.",
        page: 1,
        heading: false,
      },
      {
        file: "word/document.xml",
        index: 2,
        label: "Tableau 1",
        text: "",
        page: 1,
        heading: false,
        table: {
          headers: ["Canal", "Volume", "Revenu"],
          rows: [
            ["USSD", "450 000", "1 250 000 TND"],
            ["Web", "120 000", "890 000 TND"],
          ],
        },
      },
    ];

    it("renders live word count, character count, and reading time in stats bar", () => {
      render(<WordEditingWorkspace blocks={blocks} onChange={vi.fn()} />);

      // Verify stats bar is rendered
      const statsBar = screen.getByTestId("word-stats-bar");
      expect(statsBar).toBeDefined();

      const wordCountBadge = screen.getByTestId("word-count-badge");
      expect(wordCountBadge.textContent).toContain("mots");
      expect(wordCountBadge.textContent).toContain("37 mots");

      const charCountBadge = screen.getByTestId("char-count-badge");
      expect(charCountBadge.textContent).toContain("caractères");

      const readingTimeBadge = screen.getByTestId("reading-time-badge");
      expect(readingTimeBadge.textContent).toContain("~1 min de lecture");
    });

    it("opens detailed document metrics modal with words, characters and speech timing", () => {
      render(<WordEditingWorkspace blocks={blocks} onChange={vi.fn()} />);

      // Initially closed
      expect(screen.queryByTestId("document-metrics-modal")).toBeNull();

      // Click "Statistiques" button
      const statsBtn = screen.getByTestId("show-stats-modal-btn");
      fireEvent.click(statsBtn);

      // Modal appears
      const modal = screen.getByTestId("document-metrics-modal");
      expect(modal).toBeDefined();

      expect(screen.getByTestId("modal-word-count")).toHaveTextContent("37");
      expect(screen.getByTestId("modal-char-count")).toBeDefined();
      expect(screen.getByTestId("modal-char-no-spaces")).toBeDefined();
      expect(screen.getByTestId("modal-page-count")).toHaveTextContent("1");
      expect(screen.getByTestId("modal-reading-time").textContent).toContain("1 min");
      expect(screen.getByTestId("modal-speaking-time").textContent).toContain("1 min");

      // Close modal
      const closeBtn = screen.getByTestId("close-metrics-modal-btn");
      fireEvent.click(closeBtn);
      expect(screen.queryByTestId("document-metrics-modal")).toBeNull();
    });
  });

  describe("PDF Document Reading Metrics (PdfViewerScreen)", () => {
    it("renders reading metrics pill in PDF viewer header", () => {
      const mockFile = {
        id: "pdf-doc-kpi",
        name: "Synthese_Telecom_2026.pdf",
        kind: "pdf" as const,
        size: 1024 * 400,
        createdAt: Date.now(),
        dataUrl: "data:application/pdf;base64,JVBERi0xLjQK",
        metadata: {
          pageCount: 3,
          summary:
            "Analyse complète des transactions télécoms et performances de distribution pour l'exercice 2026.",
          findings: [
            {
              title: "Volume record sur le canal USSD",
              summary: "Une augmentation remarquable a été constatée durant les heures de pointe.",
              bullets: ["Pic à 14h", "Disponibilité 99.8%"],
              risk: "low" as const,
            },
          ],
        },
      };

      render(<PdfViewerScreen file={mockFile} />);

      const metricsPill = screen.getByTestId("pdf-reading-metrics");
      expect(metricsPill).toBeDefined();

      const readingTime = screen.getByTestId("pdf-reading-time");
      expect(readingTime.textContent).toContain("min de lecture");

      const wordCount = screen.getByTestId("pdf-word-count");
      expect(wordCount.textContent).toContain("mots");
    });
  });
});
