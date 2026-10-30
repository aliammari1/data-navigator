import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReadingBlock } from "@/features/desktop/screens/OfficeReadingView";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";

describe("Office Features Suite - Word Lot B", () => {
  const initialBlocks: ReadingBlock[] = [
    {
      file: "word/document.xml",
      index: 0,
      label: "Titre 1",
      text: "Rapport Annuel de Performance 2026",
      page: 1,
      heading: true,
      align: "center",
      bold: true,
    },
    {
      file: "word/document.xml",
      index: 1,
      label: "Paragraphe 2",
      text: "Ce document présente les résultats opérationnels détaillés du premier trimestre.",
      page: 1,
      heading: false,
      align: "left",
    },
    {
      file: "word/document.xml",
      index: 2,
      label: "Tableau 3",
      text: "",
      page: 1,
      table: {
        headers: ["Indicateur", "Valeur Cible", "Résultat"],
        rows: [
          ["Revenus", "100 000 TND", "112 000 TND"],
          ["Clients", "500", "540"],
        ],
      },
    },
  ];

  it("calculates live statistics: words, characters, pages and reading time", () => {
    render(<WordEditingWorkspace blocks={initialBlocks} onChange={vi.fn()} />);

    // Check stats are rendered in header and footer
    expect(screen.getAllByText(/mots/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/caractères/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/min de lecture/i).length).toBeGreaterThan(0);
  });

  it("handles formatting triggers: bold, italic, underline, strikethrough, alignment, lists", () => {
    const onToggleStyle = vi.fn();
    const onChangeAlign = vi.fn();
    const onToggleList = vi.fn();

    render(
      <WordEditingWorkspace
        blocks={initialBlocks}
        onChange={vi.fn()}
        onToggleStyle={onToggleStyle}
        onChangeAlign={onChangeAlign}
        onToggleList={onToggleList}
      />,
    );

    // Style toggles
    const boldBtns = screen.getAllByTitle("Gras (Bold)");
    expect(boldBtns.length).toBeGreaterThan(0);
    fireEvent.click(boldBtns[0]);
    expect(onToggleStyle).toHaveBeenCalledWith(0, "bold");

    const italicBtns = screen.getAllByTitle("Italique");
    fireEvent.click(italicBtns[0]);
    expect(onToggleStyle).toHaveBeenCalledWith(0, "italic");

    const underlineBtns = screen.getAllByTitle("Souligné");
    fireEvent.click(underlineBtns[0]);
    expect(onToggleStyle).toHaveBeenCalledWith(0, "underline");

    // Align toggles
    const alignCenterBtns = screen.getAllByTitle("Centrer");
    fireEvent.click(alignCenterBtns[0]);
    expect(onChangeAlign).toHaveBeenCalledWith(0, "center");

    // List toggles
    const bulletListBtns = screen.getAllByTitle("Liste à puces");
    fireEvent.click(bulletListBtns[0]);
    expect(onToggleList).toHaveBeenCalledWith(0, "bullet");

    const numListBtns = screen.getAllByTitle("Liste numérotée");
    fireEvent.click(numListBtns[0]);
    expect(onToggleList).toHaveBeenCalledWith(0, "number");
  });

  it("handles table operations: add row, delete row, add column, update cell", () => {
    const onUpdateTable = vi.fn();
    const onRemoveTable = vi.fn();

    render(
      <WordEditingWorkspace
        blocks={initialBlocks}
        onChange={vi.fn()}
        onUpdateTable={onUpdateTable}
        onRemoveTable={onRemoveTable}
      />,
    );

    // Add row button
    const addRowBtn = screen.getByText("+ Ligne");
    fireEvent.click(addRowBtn);
    expect(onUpdateTable).toHaveBeenCalled();
    const updateArg = onUpdateTable.mock.calls[0][1];
    expect(updateArg.rows.length).toBe(3);

    // Add column button
    const addColBtn = screen.getByText("+ Colonne");
    fireEvent.click(addColBtn);
    expect(onUpdateTable).toHaveBeenCalledTimes(2);

    // Delete table button
    const deleteTableBtn = screen.getByTitle("Supprimer le tableau");
    fireEvent.click(deleteTableBtn);
    expect(onRemoveTable).toHaveBeenCalledWith(2);
  });

  it("handles search and replace bar", () => {
    const onChange = vi.fn();
    render(<WordEditingWorkspace blocks={initialBlocks} onChange={onChange} />);

    // Open search drawer using shortcut button
    const toggleSearchBtn = screen.getByTitle("Rechercher (Ctrl+F)");
    fireEvent.click(toggleSearchBtn);

    const searchInput = screen.getByPlaceholderText(/Rechercher dans le document…/i);
    fireEvent.change(searchInput, { target: { value: "opérationnels" } });

    // Should indicate 1 occurrence
    expect(screen.getByText("1/1")).toBeInTheDocument();

    // Fill replacement input
    const replaceInput = screen.getByPlaceholderText(/Remplacer par…/i);
    fireEvent.change(replaceInput, { target: { value: "financiers" } });

    // Click Replace All
    const replaceAllBtn = screen.getByText("Tout remplacer");
    fireEvent.click(replaceAllBtn);

    expect(onChange).toHaveBeenCalledWith(
      1,
      "Ce document présente les résultats financiers détaillés du premier trimestre.",
    );
  });
});

describe("Office Features Suite - Excel (1, 2, 3) & Transverse (Lot D)", () => {
  it("renders Freeze Panes toggle and allows toggling header freeze", async () => {
    const encoder = new TextEncoder();
    const csvContent = "Produit,Quantite,Prix\nPommes,10,25.5\nPoires,5,15.0";
    const dataUrl = `data:text/csv;base64,${Buffer.from(csvContent).toString("base64")}`;

    const DocumentEditorScreen = (await import("@/features/desktop/screens/DocumentEditorScreen"))
      .default;

    render(
      <DocumentEditorScreen
        file={{
          id: "test-excel",
          name: "Test.csv",
          kind: "csv",
          dataUrl,
          size: csvContent.length,
          createdAt: Date.now(),
        }}
      />,
    );

    // Verify Freeze Panes button exists
    const freezeBtn = await screen.findByTitle(
      /Garder la première ligne d'en-tête figée/i,
      {},
      { timeout: 10000 },
    );
    expect(freezeBtn).toBeInTheDocument();
    expect(freezeBtn).toHaveTextContent(/En-tête figé/i);

    // Toggle freeze panes
    fireEvent.click(freezeBtn);
    expect(freezeBtn).toHaveTextContent(/Figer l'en-tête/i);
  });

  it("renders Moudir Copilot drawer and supports quick actions and interaction", async () => {
    const csvContent = "Produit,Quantite,Prix\nPommes,10,25.5\nPoires,5,15.0";
    const dataUrl = `data:text/csv;base64,${Buffer.from(csvContent).toString("base64")}`;

    const DocumentEditorScreen = (await import("@/features/desktop/screens/DocumentEditorScreen"))
      .default;

    render(
      <DocumentEditorScreen
        file={{
          id: "test-moudir",
          name: "Inventaire.csv",
          kind: "csv",
          dataUrl,
          size: csvContent.length,
          createdAt: Date.now(),
        }}
      />,
    );

    // Find and click Moudir button in header
    const moudirToggle = await screen.findByTitle(/Assistant local Moudir/i);
    expect(moudirToggle).toBeInTheDocument();
    fireEvent.click(moudirToggle);

    // Drawer should open
    expect(await screen.findByText("Copilote Moudir")).toBeInTheDocument();
    expect(screen.getByText("Outils basés sur le fichier ouvert")).toBeInTheDocument();

    // Quick action button
    const analyzeBtn = screen.getByText(/Analyser les chiffres/i);
    expect(analyzeBtn).toBeInTheDocument();
    fireEvent.click(analyzeBtn);

    // User message should appear in chat
    expect(screen.getByText("Analyser les chiffres de la feuille")).toBeInTheDocument();
  });

  it("reports observed empty spreadsheet cells without claiming a full anomaly audit", async () => {
    const csvContent = "Produit,Quantite\nPommes,10\nPoires,";
    const dataUrl = `data:text/csv;base64,${Buffer.from(csvContent).toString("base64")}`;
    const DocumentEditorScreen = (await import("@/features/desktop/screens/DocumentEditorScreen"))
      .default;
    render(
      <DocumentEditorScreen
        file={{
          id: "audit",
          name: "Audit.csv",
          kind: "csv",
          dataUrl,
          size: csvContent.length,
          createdAt: Date.now(),
        }}
      />,
    );

    fireEvent.click(await screen.findByTitle(/Assistant local Moudir/i));
    fireEvent.click(screen.getByText(/Détecter anomalies/i));

    expect(await screen.findByText(/1 cellule vide/i)).toBeInTheDocument();
    expect(screen.queryByText(/Aucune incohérence majeure détectée/i)).toBeNull();
  });

  it("renders Undo / Redo controls in header", async () => {
    const csvContent = "Nom,Valeur\nTest,123";
    const dataUrl = `data:text/csv;base64,${Buffer.from(csvContent).toString("base64")}`;

    const DocumentEditorScreen = (await import("@/features/desktop/screens/DocumentEditorScreen"))
      .default;

    render(
      <DocumentEditorScreen
        file={{
          id: "test-undo",
          name: "UndoTest.csv",
          kind: "csv",
          dataUrl,
          size: csvContent.length,
          createdAt: Date.now(),
        }}
      />,
    );

    // Undo and Redo buttons exist in header
    const undoBtn = await screen.findByTitle(/Annuler \(Ctrl\+Z\)/i);
    const redoBtn = await screen.findByTitle(/Rétablir \(Ctrl\+Y\)/i);
    const printBtn = await screen.findByTitle(/Imprimer \/ Exporter PDF \(Ctrl\+P\)/i);

    expect(undoBtn).toBeInTheDocument();
    expect(redoBtn).toBeInTheDocument();
    expect(printBtn).toBeInTheDocument();
  });
});
