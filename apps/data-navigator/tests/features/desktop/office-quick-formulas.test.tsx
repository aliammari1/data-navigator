import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("Spreadsheet Quick Formula Palette & Number Formats", () => {
  it("renders all currency formatters (TND, EUR, USD) and number tools in the Accueil ribbon", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Test.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Catégorie%2CMontant%0AVentes%2C150%0AServices%2C350",
        }}
      />,
    );

    // File name region is rendered
    expect(await screen.findByRole("region", { name: "Test" })).toBeInTheDocument();

    // Verify formatters are present in the Accueil ribbon
    expect(screen.getByRole("button", { name: "TND" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "EUR €" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "USD $" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "%" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "123" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: ".00" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Date" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Texte" })).toBeInTheDocument();
  });

  it("renders quick formula buttons (Somme, Moyenne, Max, Min, Nb)", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Budget.csv",
          kind: "csv",
          dataUrl: "data:text/csv,Catégorie%2CMontant%0AA%2C10%0AB%2C20",
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Budget" })).toBeInTheDocument();

    // Verify all formula buttons exist in the toolbar
    expect(screen.getByRole("button", { name: "∑ Somme" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "x̄ Moyenne" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Max" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Min" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nb" })).toBeInTheDocument();
  });

  it("switches to the Formules ribbon and shows extended function buttons", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Calculs.csv",
          kind: "csv",
          dataUrl: "data:text/csv,X%2CY%0A1%2C2",
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Calculs" })).toBeInTheDocument();

    // Click on "Formules" tab in ribbon
    fireEvent.click(screen.getByRole("button", { name: "Formules" }));

    // Extended formula buttons should be visible
    expect(screen.getByRole("button", { name: "Somme" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Moyenne" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nombre" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Maximum" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Minimum" })).toBeInTheDocument();
  });
});
