import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("spreadsheet workspace", () => {
  it("can hide the ribbon while keeping the formula bar and sheet visible", async () => {
    render(
      <OfficeFileEditor
        file={{
          name: "Revenue.csv",
          kind: "csv",
          dataUrl: "data:text/csv,name%2Cvalue%0ARevenue%2C42",
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Revenue" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Masquer les outils" }));
    expect(screen.queryByRole("button", { name: "Insertion" })).toBeNull();
    expect(
      screen.getByPlaceholderText("Valeur ou formule de la cellule sélectionnée…"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Afficher les outils" }));
    expect(screen.getByRole("button", { name: "Insertion" })).toBeInTheDocument();
  });
});
