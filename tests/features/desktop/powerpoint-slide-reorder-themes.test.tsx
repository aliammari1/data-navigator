import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import PowerPointEditingWorkspace from "@/features/desktop/screens/PowerPointEditingWorkspace";

describe("Milestone 28: PowerPoint Slide Duplicate, Reorder & Executive Themes", () => {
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
      text: "Croissance des flux télécoms et automatisation.",
      page: 1,
      heading: false,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 2,
      label: "Titre Slide 2",
      text: "Indicateurs Financiers",
      page: 2,
      heading: true,
    },
    {
      file: "ppt/slides/slide2.xml",
      index: 3,
      label: "Corps Slide 2",
      text: "Revenus mensuels : 4.2M TND (+18%).",
      page: 2,
      heading: false,
    },
    {
      file: "ppt/slides/slide3.xml",
      index: 4,
      label: "Titre Slide 3",
      text: "Feuille de Route Q3/Q4",
      page: 3,
      heading: true,
    },
  ];

  describe("Slide Reordering & Duplicate", () => {
    it("renders slide move up/down buttons and triggers callbacks", () => {
      const onMoveSlide = vi.fn();
      const onDuplicateSlide = vi.fn();

      render(
        <PowerPointEditingWorkspace
          blocks={blocks}
          pageCount={3}
          onChange={vi.fn()}
          onMoveSlide={onMoveSlide}
          onDuplicateSlide={onDuplicateSlide}
        />,
      );

      // Slide 1: Move up is disabled (it's the first slide)
      const upSlide1 = screen.getByTestId("move-slide-up-1");
      expect(upSlide1).toBeDisabled();

      // Slide 1: Move down is enabled
      const downSlide1 = screen.getByTestId("move-slide-down-1");
      expect(downSlide1).not.toBeDisabled();
      fireEvent.click(downSlide1);
      expect(onMoveSlide).toHaveBeenCalledWith(1, "down");

      // Slide 2: Both move up and move down are enabled
      const upSlide2 = screen.getByTestId("move-slide-up-2");
      expect(upSlide2).not.toBeDisabled();
      fireEvent.click(upSlide2);
      expect(onMoveSlide).toHaveBeenCalledWith(2, "up");

      // Slide 3: Move down is disabled (it's the last slide)
      const downSlide3 = screen.getByTestId("move-slide-down-3");
      expect(downSlide3).toBeDisabled();

      // Duplicate button triggers onDuplicateSlide
      const dupBtn = screen.getByTestId("duplicate-slide-2");
      fireEvent.click(dupBtn);
      expect(onDuplicateSlide).toHaveBeenCalledWith(2);
    });
  });

  describe("Executive Corporate Themes", () => {
    it("renders theme selector with all 4 executive corporate presets", () => {
      render(<PowerPointEditingWorkspace blocks={blocks} pageCount={3} onChange={vi.fn()} />);

      const themeSelector = screen.getByTestId("theme-selector");
      expect(themeSelector).toBeDefined();

      expect(screen.getByTestId("theme-btn-classic")).toHaveTextContent("Classique Blanc");
      expect(screen.getByTestId("theme-btn-navy")).toHaveTextContent("Bleu Marine");
      expect(screen.getByTestId("theme-btn-emerald")).toHaveTextContent("Sombre Émeraude");
      expect(screen.getByTestId("theme-btn-slate")).toHaveTextContent("Ardoise Moderne");
    });

    it("switches theme on click and updates slide stage styles", () => {
      const onThemeChange = vi.fn();

      render(
        <PowerPointEditingWorkspace
          blocks={blocks}
          pageCount={3}
          onChange={vi.fn()}
          onThemeChange={onThemeChange}
        />,
      );

      const stage = screen.getByTestId("powerpoint-slide-stage");
      // Initially classic (white background)
      expect(stage.className).toContain("bg-white");

      // Click "Bleu Marine" theme
      fireEvent.click(screen.getByTestId("theme-btn-navy"));
      expect(onThemeChange).toHaveBeenCalledWith("navy");
      expect(stage.className).toContain(
        "bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900",
      );
      expect(stage.className).toContain("text-white");

      // Click "Sombre Émeraude" theme
      fireEvent.click(screen.getByTestId("theme-btn-emerald"));
      expect(onThemeChange).toHaveBeenCalledWith("emerald");
      expect(stage.className).toContain("emerald-950");

      // Click "Ardoise Moderne" theme
      fireEvent.click(screen.getByTestId("theme-btn-slate"));
      expect(onThemeChange).toHaveBeenCalledWith("slate");
      expect(stage.className).toContain("zinc-900");
    });

    it("applies active executive theme to Diaporama presentation mode", () => {
      render(
        <PowerPointEditingWorkspace
          blocks={blocks}
          pageCount={3}
          onChange={vi.fn()}
          theme="navy"
        />,
      );

      // Launch Diaporama
      fireEvent.click(screen.getByRole("button", { name: "Lancer le diaporama" }));

      const presStage = screen.getByTestId("presentation-slide-stage");
      expect(presStage).toBeDefined();
      expect(presStage.className).toContain("via-blue-950");
      expect(presStage.className).toContain("text-white");
    });
  });
});
