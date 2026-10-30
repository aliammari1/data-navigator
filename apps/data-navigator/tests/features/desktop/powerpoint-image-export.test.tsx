import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  generatePresentationHtmlCarousel,
  generatePresentationJson,
  generateSlideSvg,
} from "@/features/desktop/lib/powerpoint-exporter";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import PowerPointEditingWorkspace from "@/features/desktop/screens/PowerPointEditingWorkspace";
import { useDesktopStore } from "@/features/desktop/store/desktop-store";

describe("Milestone 44: Office PowerPoint Slide Presentation Export to High-Res Image Strip / PNG Carousel", () => {
  const blocks: ReadingBlock[] = [
    {
      file: "ppt/slides/slide1.xml",
      index: 0,
      label: "Titre Slide 1",
      text: "Stratégie Exécutive 2026",
      page: 1,
      heading: true,
    },
    {
      file: "ppt/slides/slide1.xml",
      index: 1,
      label: "Corps Slide 1",
      text: "Croissance des flux télécoms et automatisation opérationnelle.",
      page: 1,
      heading: false,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 2,
      label: "Titre Slide 2",
      text: "Indicateurs Financiers & SLA",
      page: 2,
      heading: true,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 3,
      label: "Corps Slide 2",
      text: "Revenus mensuels : 4.8M TND (+22%).\nTaux de succès global : 96.4%.",
      page: 2,
      heading: false,
    },
  ];

  beforeEach(() => {
    useDesktopStore.setState({ desktopFiles: [] });
    // Mock navigator.clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  describe("powerpoint-exporter pure generators", () => {
    it("generates crisp SVG with viewBox, slide texts, and theme colors", () => {
      const svgClassic = generateSlideSvg(1, blocks, [], "classic");
      expect(svgClassic).toContain('viewBox="0 0 960 540"');
      expect(svgClassic).toContain("Stratégie Exécutive 2026");
      expect(svgClassic).toContain("Croissance des flux télécoms");
      expect(svgClassic).toContain("Diapo 1");

      const svgNavy = generateSlideSvg(2, blocks, [], "navy");
      expect(svgNavy).toContain("Indicateurs Financiers &amp; SLA");
      expect(svgNavy).toContain("#172554");
      expect(svgNavy).toContain("Diapo 2");
    });

    it("generates standalone interactive HTML carousel containing all slides", () => {
      const html = generatePresentationHtmlCarousel(
        [1, 2],
        blocks,
        [],
        "emerald",
        "Rapport Télécom T2",
      );
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Rapport Télécom T2");
      expect(html).toContain("Stratégie Exécutive 2026");
      expect(html).toContain("Indicateurs Financiers &amp; SLA");
      expect(html).toContain("slide-stage");
      expect(html).toContain("carousel-strip");
      expect(html).toContain("toggleFullscreen");
    });

    it("generates structured presentation JSON deck", () => {
      const jsonStr = generatePresentationJson([1, 2], blocks, [], "slate");
      const parsed = JSON.parse(jsonStr);
      expect(parsed.theme).toBe("slate");
      expect(parsed.slideCount).toBe(2);
      expect(parsed.pages[0].page).toBe(1);
      expect(parsed.pages[1].blocks).toHaveLength(2);
    });
  });

  describe("PowerPointEditingWorkspace export modal and UI interactions", () => {
    it("renders export button in the workspace toolbar", () => {
      render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

      const exportBtn = screen.getByTestId("export-slides-images-btn");
      expect(exportBtn).toBeInTheDocument();
      expect(exportBtn).toHaveTextContent("Exporter");
    });

    it("opens export modal with live preview, slide indicators, and thumbnail strip", () => {
      render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

      fireEvent.click(screen.getByTestId("export-slides-images-btn"));

      const modal = screen.getByTestId("powerpoint-image-export-modal");
      expect(modal).toBeInTheDocument();

      // Slide indicator and preview stage
      expect(screen.getByTestId("export-slide-indicator")).toHaveTextContent("Diapositive 1 / 2");
      expect(screen.getByTestId("export-slide-preview")).toBeInTheDocument();

      // Navigation buttons
      const prevBtn = screen.getByTestId("export-carousel-prev-btn");
      const nextBtn = screen.getByTestId("export-carousel-next-btn");
      expect(prevBtn).toBeDisabled();
      expect(nextBtn).not.toBeDisabled();

      // Navigate to next slide
      fireEvent.click(nextBtn);
      expect(screen.getByTestId("export-slide-indicator")).toHaveTextContent("Diapositive 2 / 2");
      expect(nextBtn).toBeDisabled();
      expect(prevBtn).not.toBeDisabled();

      // Thumbnails clickable
      const thumb1 = screen.getByTestId("export-thumb-1");
      fireEvent.click(thumb1);
      expect(screen.getByTestId("export-slide-indicator")).toHaveTextContent("Diapositive 1 / 2");
    });

    it("allows switching export scope and formats", () => {
      render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

      fireEvent.click(screen.getByTestId("export-slides-images-btn"));

      // Scope buttons
      const scopeAll = screen.getByTestId("export-scope-all");
      const scopeCurrent = screen.getByTestId("export-scope-current");
      expect(scopeAll).toBeInTheDocument();
      expect(scopeCurrent).toBeInTheDocument();

      fireEvent.click(scopeCurrent);
      expect(scopeCurrent).toHaveClass("border-orange-500");

      // Format options
      const fmtSvg = screen.getByTestId("export-format-svg");
      const fmtJson = screen.getByTestId("export-format-json");
      const fmtHtml = screen.getByTestId("export-format-html");

      fireEvent.click(fmtSvg);
      expect(fmtSvg).toHaveClass("border-orange-500");

      fireEvent.click(fmtJson);
      expect(fmtJson).toHaveClass("border-orange-500");

      fireEvent.click(fmtHtml);
      expect(fmtHtml).toHaveClass("border-orange-500");
    });

    it("saves export directly to desktop files with #Présentation and #Export tags", () => {
      render(
        <PowerPointEditingWorkspace
          blocks={blocks}
          pageCount={2}
          onChange={vi.fn()}
          fileName="Synthese_Operations_2026.pptx"
        />,
      );

      fireEvent.click(screen.getByTestId("export-slides-images-btn"));

      const saveBtn = screen.getByTestId("export-save-to-desktop-btn");
      fireEvent.click(saveBtn);

      // Feedback message displayed
      const feedback = screen.getByTestId("export-saved-feedback");
      expect(feedback).toHaveTextContent("Enregistré sur le Bureau");

      // File added to desktopFiles store
      const files = useDesktopStore.getState().desktopFiles;
      expect(files).toHaveLength(1);
      expect(files[0].name).toMatch(/^Synthese_Operations_2026-deck-\d+\.html$/);
      expect(files[0].kind).toBe("report");
      expect(files[0].tags).toEqual(["#Présentation", "#Export"]);
    });

    it("copies presentation content to clipboard and closes modal", async () => {
      render(<PowerPointEditingWorkspace blocks={blocks} pageCount={2} onChange={vi.fn()} />);

      fireEvent.click(screen.getByTestId("export-slides-images-btn"));

      const copyBtn = screen.getByTestId("export-copy-btn");
      fireEvent.click(copyBtn);

      expect(navigator.clipboard.writeText).toHaveBeenCalled();
      await waitFor(() => {
        expect(screen.getByTestId("export-copied-badge")).toHaveTextContent(
          "Code copié dans le presse-papier !",
        );
      });

      // Close modal
      const closeBtn = screen.getByTestId("close-export-modal-btn");
      fireEvent.click(closeBtn);
      expect(screen.queryByTestId("powerpoint-image-export-modal")).not.toBeInTheDocument();
    });
  });
});
