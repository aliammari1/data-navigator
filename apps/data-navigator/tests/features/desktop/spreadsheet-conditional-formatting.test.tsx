import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("Spreadsheet Conditional Formatting Rules Engine", () => {
  const sampleDataUrl =
    "data:text/csv,Produit%2CVentes%2CPrix%0ASmartphone%2C15%2C1200%0ATablette%2C5%2C600%0AAccessoire%2C-2%2C50%0ASmartphone%20Pro%2C8%2C1800%0AIncident%2CERR_NET%2C0";

  beforeEach(() => {
    localStorage.clear();
  });

  it("opens and closes conditional formatting modal via ribbon button", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "cf-test-1",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    const cfBtn = screen.getByTestId("open-conditional-formatting-btn");
    expect(cfBtn).toBeInTheDocument();
    expect(cfBtn).toHaveTextContent(/Format conditionnel/i);

    // Modal initially closed
    expect(screen.queryByTestId("conditional-formatting-modal")).not.toBeInTheDocument();

    // Open modal
    fireEvent.click(cfBtn);
    expect(screen.getByTestId("conditional-formatting-modal")).toBeInTheDocument();
    expect(screen.getByTestId("cf-rule-type-select")).toBeInTheDocument();
    expect(screen.getByTestId("cf-rule-value-input")).toBeInTheDocument();
    expect(screen.getByTestId("cf-style-preset-select")).toBeInTheDocument();
    expect(screen.getByTestId("cf-add-rule-btn")).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByTestId("close-conditional-formatting-btn"));
    expect(screen.queryByTestId("conditional-formatting-modal")).not.toBeInTheDocument();
  });

  it("adds custom greaterThan rule and applies formatting to matching cells", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "cf-test-2",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    // Open modal
    fireEvent.click(screen.getByTestId("open-conditional-formatting-btn"));

    // Set rule: greaterThan 1000 with green style
    fireEvent.change(screen.getByTestId("cf-rule-type-select"), {
      target: { value: "greaterThan" },
    });
    fireEvent.change(screen.getByTestId("cf-rule-value-input"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByTestId("cf-style-preset-select"), {
      target: { value: "green" },
    });

    // Apply rule
    fireEvent.click(screen.getByTestId("cf-add-rule-btn"));

    // Active rules badge should show 1
    expect(screen.getByTestId("cf-active-rules-badge")).toHaveTextContent("1");

    // Check cells matching > 1000:
    // C2 is 1200 -> matched!
    // C5 is 1800 -> matched!
    // C3 is 600 -> not matched
    const cellC2 = screen.getByTestId("cell-td-C2");
    expect(cellC2).toHaveAttribute("data-cf-matched");
    expect(cellC2.getAttribute("data-cf-matched")).toBeTruthy();

    const cellC5 = screen.getByTestId("cell-td-C5");
    expect(cellC5).toHaveAttribute("data-cf-matched");

    const cellC3 = screen.getByTestId("cell-td-C3");
    expect(cellC3.getAttribute("data-cf-matched")).toBeFalsy();
  });

  it("applies positive/negative quick preset and colors cells accordingly", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "cf-test-3",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-conditional-formatting-btn"));

    // Click quick preset: Positif & Négatif
    fireEvent.click(screen.getByTestId("cf-preset-positive-negative"));

    // Should create 2 rules (> 0 and < 0)
    expect(screen.getByTestId("cf-active-rules-badge")).toHaveTextContent("2");

    // B4 is -2 (negative) -> matched
    const cellB4 = screen.getByTestId("cell-td-B4");
    expect(cellB4).toHaveAttribute("data-cf-matched");

    // B2 is 15 (positive) -> matched
    const cellB2 = screen.getByTestId("cell-td-B2");
    expect(cellB2).toHaveAttribute("data-cf-matched");
  });

  it("applies error text preset, highlights incident codes, and clears all rules", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "cf-test-4",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-conditional-formatting-btn"));

    // Click quick preset: Erreurs & Échecs
    fireEvent.click(screen.getByTestId("cf-preset-errors"));

    // Cell B6 has "ERR_NET" -> matched!
    const cellB6 = screen.getByTestId("cell-td-B6");
    expect(cellB6).toHaveAttribute("data-cf-matched");

    // Click "Effacer tout"
    const clearBtn = screen.getByTestId("cf-clear-all-rules-btn");
    fireEvent.click(clearBtn);

    // Badge should disappear and cells no longer matched
    expect(screen.queryByTestId("cf-active-rules-badge")).not.toBeInTheDocument();
    expect(cellB6.getAttribute("data-cf-matched")).toBeFalsy();
  });

  it("applies 3-color scale preset across numeric ranges", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "cf-test-5",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-conditional-formatting-btn"));

    // Click quick preset: Échelle 3 couleurs
    fireEvent.click(screen.getByTestId("cf-preset-color-scale"));

    expect(screen.getByTestId("cf-active-rules-badge")).toHaveTextContent("1");

    // Numeric cells should be formatted with RGB color scale
    const cellC5 = screen.getByTestId("cell-td-C5"); // Max value (1800)
    expect(cellC5).toHaveAttribute("data-cf-matched");
    expect(cellC5.style.backgroundColor).toMatch(/rgb\(/);
  });
});
