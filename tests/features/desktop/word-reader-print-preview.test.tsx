import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";

describe("Word Document Reader & Print Preview Mode", () => {
  const sampleBlocks = [
    {
      file: "word/document.xml",
      index: 0,
      label: "Titre 1",
      text: "Rapport d'activité Télécom 2026",
      page: 1,
      heading: true,
      align: "center" as const,
    },
    {
      file: "word/document.xml",
      index: 1,
      label: "Paragraphe 1",
      text: "Ce document présente les résultats consolidés du réseau.",
      page: 1,
      heading: false,
    },
    {
      file: "word/document.xml",
      index: 2,
      label: "Paragraphe 2",
      text: "Page 2 : Analyse détaillée des KPI et des volumes de transactions.",
      page: 2,
      heading: false,
    },
  ];

  it("renders zoom controls and scales document", () => {
    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    // Default zoom is 100%
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Click ZoomIn
    const zoomInBtn = screen.getByRole("button", { name: "Zoom avant" });
    fireEvent.click(zoomInBtn);
    expect(screen.getByText("125%")).toBeInTheDocument();

    // Click ZoomOut
    const zoomOutBtn = screen.getByRole("button", { name: "Zoom arrière" });
    fireEvent.click(zoomOutBtn);
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("toggles print preview mode and renders typography instead of editable textareas", () => {
    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    // Initially in edit mode: textareas are rendered
    expect(screen.getByRole("textbox", { name: "Titre 1" })).toBeInTheDocument();
    expect(screen.getAllByText("Édition").length).toBeGreaterThanOrEqual(1);

    // Click on "Aperçu impression"
    const previewBtn = screen.getByRole("button", { name: /aperçu impression/i });
    fireEvent.click(previewBtn);

    // Now in preview mode: textareas are gone, text is displayed in typography divs
    expect(screen.queryByRole("textbox", { name: "Titre 1" })).toBeNull();
    expect(screen.getAllByText("Rapport d'activité Télécom 2026").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Aperçu · Page 1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Page 1 sur 2")).toBeInTheDocument();

    // Toggle back to edit mode via the toggle button
    fireEvent.click(screen.getByRole("button", { name: /édition/i }));
    expect(screen.getByRole("textbox", { name: "Titre 1" })).toBeInTheDocument();
  });

  it("provides an Imprimer button that triggers window.print", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    const printBtn = screen.getByRole("button", { name: /imprimer/i });
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });
});
