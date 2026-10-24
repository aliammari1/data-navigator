import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("Spreadsheet Cell Comment & Annotation Threads", () => {
  const sampleDataUrl =
    "data:text/csv,Produit%2CVentes%2CPrix%0ASmartphone%2C15%2C1200%0ATablette%2C5%2C600%0ACasque%2C30%2C150";

  beforeEach(() => {
    localStorage.clear();
  });

  it("renders comments toggle button in ribbon and toggles comments drawer", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();
    const toggleBtn = screen.getByTestId("toggle-comments-drawer-btn");
    expect(toggleBtn).toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Commentaires");

    // Drawer should initially not be visible
    expect(screen.queryByTestId("spreadsheet-comments-drawer")).not.toBeInTheDocument();

    // Click toggle to open drawer
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("spreadsheet-comments-drawer")).toBeInTheDocument();
    expect(screen.getByText("Commentaires & Notes")).toBeInTheDocument();

    // Close button closes the drawer
    fireEvent.click(screen.getByTestId("comments-drawer-close-btn"));
    expect(screen.queryByTestId("spreadsheet-comments-drawer")).not.toBeInTheDocument();
  });

  it("adds a comment to the active cell, rendering corner indicator and comment card", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    // Focus on cell B2 (value: 15)
    const cellB2Input = screen.getByLabelText("Ventes B2");
    fireEvent.focus(cellB2Input);

    // Open comments drawer
    fireEvent.click(screen.getByTestId("toggle-comments-drawer-btn"));

    // Check active cell label in drawer
    expect(screen.getByText(/Ventes · Cellule B2/)).toBeInTheDocument();

    // Type comment
    const input = screen.getByTestId("new-cell-comment-input");
    fireEvent.change(input, {
      target: { value: "À vérifier avec la direction commerciale" },
    });

    // Submit comment
    const submitBtn = screen.getByTestId("submit-cell-comment-btn");
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    // Comment item appears in drawer
    expect(screen.getByText("À vérifier avec la direction commerciale")).toBeInTheDocument();
    expect(screen.getByText("Ventes!B2")).toBeInTheDocument();

    // Corner indicator appears on cell B2
    const indicator = screen.getByTestId("cell-comment-indicator-B2");
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveAttribute("title", "1 commentaire(s) (non résolu)");
  });

  it("resolves and reopens comments, updating filter tabs", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    // Select cell and add comment
    fireEvent.focus(screen.getByLabelText("Ventes C2"));
    fireEvent.click(screen.getByTestId("toggle-comments-drawer-btn"));

    const input = screen.getByTestId("new-cell-comment-input");
    fireEvent.change(input, { target: { value: "Tarif promotionnel confirmé" } });
    fireEvent.click(screen.getByTestId("submit-cell-comment-btn"));

    expect(screen.getByText("Tarif promotionnel confirmé")).toBeInTheDocument();
    expect(screen.getByTestId("comments-filter-active")).toHaveTextContent("Actifs (1)");
    expect(screen.getByTestId("comments-filter-resolved")).toHaveTextContent("Résolus (0)");

    // Click resolve button
    const resolveBtn = screen.getByText("Résoudre");
    fireEvent.click(resolveBtn);

    // Now it should be marked as resolved
    expect(screen.getByTestId("comments-filter-active")).toHaveTextContent("Actifs (0)");
    expect(screen.getByTestId("comments-filter-resolved")).toHaveTextContent("Résolus (1)");
    expect(screen.getByText("Rouvrir")).toBeInTheDocument();

    // Filter to active only -> empty state
    fireEvent.click(screen.getByTestId("comments-filter-active"));
    expect(screen.getByText("Aucun commentaire dans cette vue.")).toBeInTheDocument();

    // Filter to resolved -> comment visible
    fireEvent.click(screen.getByTestId("comments-filter-resolved"));
    expect(screen.getByText("Tarif promotionnel confirmé")).toBeInTheDocument();

    // Reopen comment
    fireEvent.click(screen.getByText("Rouvrir"));
    expect(screen.getByTestId("comments-filter-active")).toHaveTextContent("Actifs (1)");
  });

  it("deletes a comment and removes the corner indicator from the cell", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    // Select cell and add comment
    fireEvent.focus(screen.getByLabelText("Ventes A3"));
    fireEvent.click(screen.getByTestId("toggle-comments-drawer-btn"));

    const input = screen.getByTestId("new-cell-comment-input");
    fireEvent.change(input, { target: { value: "Stock épuisé" } });
    fireEvent.click(screen.getByTestId("submit-cell-comment-btn"));

    expect(screen.getByTestId("cell-comment-indicator-A3")).toBeInTheDocument();

    // Delete comment
    const deleteBtn = screen.getByTitle("Supprimer le commentaire");
    fireEvent.click(deleteBtn);

    // Comment removed from drawer
    expect(screen.queryByText("Stock épuisé")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cell-comment-indicator-A3")).not.toBeInTheDocument();
  });
});
