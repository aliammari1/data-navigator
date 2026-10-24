import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";

describe("Word Document Table of Contents & Outline Generator", () => {
  const sampleBlocks: ReadingBlock[] = [
    {
      file: "word/document.xml",
      index: 0,
      label: "Titre 1",
      text: "1. Synthèse Exécutive",
      page: 1,
      heading: true,
      align: "left",
    },
    {
      file: "word/document.xml",
      index: 1,
      label: "Paragraphe 1",
      text: "Ce document présente l'audit complet du réseau télécom.",
      page: 1,
      heading: false,
    },
    {
      file: "word/document.xml",
      index: 2,
      label: "Titre 2",
      text: "2. Performance des Canaux",
      page: 2,
      heading: true,
      align: "left",
    },
    {
      file: "word/document.xml",
      index: 3,
      label: "Titre 3",
      text: "3. Analyse des Incidents & Anomalies",
      page: 3,
      heading: true,
      align: "left",
    },
  ];

  it("renders Sommaire toggle button with heading count badge", () => {
    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    const tocBtn = screen.getByTestId("toggle-toc-btn");
    expect(tocBtn).toBeInTheDocument();
    expect(tocBtn).toHaveTextContent("Sommaire");
    expect(tocBtn).toHaveTextContent("3"); // 3 headings
  });

  it("toggles the executive Table of Contents card with headings, page numbers, and dot leaders", () => {
    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    // Initially TOC card is closed
    expect(screen.queryByTestId("document-toc-card")).not.toBeInTheDocument();

    // Click on Sommaire toggle button
    fireEvent.click(screen.getByTestId("toggle-toc-btn"));

    // TOC card appears
    const tocCard = screen.getByTestId("document-toc-card");
    expect(tocCard).toBeInTheDocument();
    expect(tocCard).toHaveTextContent("Table des Matières");
    expect(tocCard).toHaveTextContent("3 sections");

    // All 3 headings are listed with page numbers
    const item0 = screen.getByTestId("toc-item-0");
    expect(item0).toHaveTextContent("1. Synthèse Exécutive");
    expect(item0).toHaveTextContent("Page 1");

    const item2 = screen.getByTestId("toc-item-2");
    expect(item2).toHaveTextContent("2. Performance des Canaux");
    expect(item2).toHaveTextContent("Page 2");

    const item3 = screen.getByTestId("toc-item-3");
    expect(item3).toHaveTextContent("3. Analyse des Incidents & Anomalies");
    expect(item3).toHaveTextContent("Page 3");

    // Close button dismisses the TOC card
    const closeBtn = screen.getByTestId("close-toc-btn");
    fireEvent.click(closeBtn);
    expect(screen.queryByTestId("document-toc-card")).not.toBeInTheDocument();
  });

  it("copies formatted Table of Contents to clipboard on Copier click", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    fireEvent.click(screen.getByTestId("toggle-toc-btn"));

    const copyBtn = screen.getByTestId("copy-toc-btn");
    expect(copyBtn).toHaveTextContent("Copier");
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining("# Table des Matières"));
    expect(writeTextMock).toHaveBeenCalledWith(
      expect.stringContaining("1. Synthèse Exécutive ...... Page 1"),
    );
    await waitFor(() => {
      expect(screen.getByText("Copié !")).toBeInTheDocument();
    });
  });

  it("scrolls to the target heading block when clicking a TOC item", () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    render(<WordEditingWorkspace blocks={sampleBlocks} onChange={vi.fn()} />);

    fireEvent.click(screen.getByTestId("toggle-toc-btn"));

    const item2 = screen.getByTestId("toc-item-2");
    fireEvent.click(item2);

    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it("displays empty notice when document has no headings", () => {
    const blocksWithoutHeadings: ReadingBlock[] = [
      {
        file: "word/document.xml",
        index: 0,
        label: "Paragraphe",
        text: "Texte sans aucun titre.",
        page: 1,
        heading: false,
      },
    ];

    render(<WordEditingWorkspace blocks={blocksWithoutHeadings} onChange={vi.fn()} />);

    fireEvent.click(screen.getByTestId("toggle-toc-btn"));

    expect(screen.getByText(/Aucun titre détecté dans ce document/i)).toBeInTheDocument();
  });
});
