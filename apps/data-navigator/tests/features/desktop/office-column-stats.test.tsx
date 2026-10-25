import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("Spreadsheet Column Auto-Fit & Header Statistics", () => {
  const sampleDataUrl =
    "data:text/csv,Produit%2CVentes%2CPrix%0ASmartphone%20Galaxy%20Ultra%20Pro%2C15%2C1200%0ATablette%2C5%2C600%0ACasque%20Audio%2C30%2C150";

  it("renders auto-fit button in spreadsheet ribbon", async () => {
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
    const autofitBtn = screen.getByTestId("autofit-columns-btn");
    expect(autofitBtn).toBeInTheDocument();
    expect(autofitBtn).toHaveTextContent("Ajuster colonnes");
  });

  it("calculates and displays column statistics when selecting a numeric column header (Column B / Ventes)", async () => {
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

    // Stats bar should initially not be visible since no column is selected
    expect(screen.queryByTestId("spreadsheet-column-stats-bar")).not.toBeInTheDocument();

    // Column B header (values: 15, 5, 30 -> count=3, sum=50, avg=16.67, min=5, max=30)
    const headerB = await screen.findByTestId("column-header-B");
    expect(headerB).toBeInTheDocument();
    fireEvent.click(headerB);

    // Now stats bar should be visible
    const statsBar = await screen.findByTestId("spreadsheet-column-stats-bar");
    expect(statsBar).toBeInTheDocument();
    expect(statsBar).toHaveTextContent("Col B");
    expect(statsBar).toHaveTextContent("Nb : 4");
    expect(statsBar).toHaveTextContent("Somme : 50");
    expect(statsBar).toHaveTextContent("Moy : 16,67");
    expect(statsBar).toHaveTextContent("Min : 5");
    expect(statsBar).toHaveTextContent("Max : 30");
  });

  it("calculates statistics for text column (Column A / count only)", async () => {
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

    // Click on Column A header (4 items including header cell)
    const headerA = await screen.findByTestId("column-header-A");
    fireEvent.click(headerA);

    const statsBar = await screen.findByTestId("spreadsheet-column-stats-bar");
    expect(statsBar).toBeInTheDocument();
    expect(statsBar).toHaveTextContent("Col A");
    expect(statsBar).toHaveTextContent("Nb : 4");
    // Non-numeric columns should not display sum or avg
    expect(statsBar).not.toHaveTextContent("Somme :");
  });

  it("triggers column auto-fit on button click and on double click header", async () => {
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

    const autofitBtn = screen.getByTestId("autofit-columns-btn");
    fireEvent.click(autofitBtn);

    const headerA = await screen.findByTestId("column-header-A");
    // Double click should also safely trigger auto-fit without crash
    fireEvent.doubleClick(headerA);
    expect(headerA).toBeInTheDocument();
  });
});
