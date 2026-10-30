import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";

describe("Spreadsheet Find & Replace Modal", () => {
  const sampleDataUrl =
    "data:text/csv,Produit%2CVentes%2CPrix%0ASmartphone%2C15%2C1200%0ATablette%2C5%2C600%0ASmartphone%20Pro%2C8%2C1800";

  beforeEach(() => {
    localStorage.clear();
  });

  it("opens modal via ribbon button and displays search inputs", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "ventes-test-1",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    const findBtn = screen.getByTestId("open-find-replace-btn");
    expect(findBtn).toBeInTheDocument();
    expect(findBtn).toHaveTextContent(/Rechercher/i);

    // Modal initially closed
    expect(screen.queryByTestId("spreadsheet-find-replace-modal")).not.toBeInTheDocument();

    // Open modal
    fireEvent.click(findBtn);
    expect(screen.getByTestId("spreadsheet-find-replace-modal")).toBeInTheDocument();
    expect(screen.getByTestId("find-cell-input")).toBeInTheDocument();
    expect(screen.getByTestId("replace-cell-input")).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByTestId("close-find-replace-btn"));
    expect(screen.queryByTestId("spreadsheet-find-replace-modal")).not.toBeInTheDocument();
  });

  it("finds matches and navigates between next and previous matches", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "ventes-test-2",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-find-replace-btn"));
    const findInput = screen.getByTestId("find-cell-input");

    // Search for "Smartphone" - appears in A2 ("Smartphone") and A4 ("Smartphone Pro")
    fireEvent.change(findInput, { target: { value: "Smartphone" } });

    // Should indicate 2 occurrences
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 2");

    // Click Next
    fireEvent.click(screen.getByTestId("find-next-btn"));
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("2 sur 2");

    // Click Prev
    fireEvent.click(screen.getByTestId("find-prev-btn"));
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 2");
  });

  it("respects match-case and entire-cell match options", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "ventes-test-3",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-find-replace-btn"));
    const findInput = screen.getByTestId("find-cell-input");

    // Lowercase "smartphone" without case matching matches 2
    fireEvent.change(findInput, { target: { value: "smartphone" } });
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 2");

    // Toggle match case -> 0 matches because data has uppercase "Smartphone"
    fireEvent.click(screen.getByTestId("match-case-toggle"));
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("0 résultat");

    // Switch case off
    fireEvent.click(screen.getByTestId("match-case-toggle"));
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 2");

    // Toggle entire cell -> only "Smartphone" in A2 matches, "Smartphone Pro" in A4 does not
    fireEvent.click(screen.getByTestId("entire-cell-toggle"));
    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 1");
  });

  it("replaces single occurrence and all occurrences across spreadsheet", async () => {
    render(
      <OfficeFileEditor
        file={{
          id: "ventes-test-4",
          name: "Ventes.csv",
          kind: "csv",
          dataUrl: sampleDataUrl,
        }}
      />,
    );

    expect(await screen.findByRole("region", { name: "Ventes" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-find-replace-btn"));
    const findInput = screen.getByTestId("find-cell-input");
    const replaceInput = screen.getByTestId("replace-cell-input");

    fireEvent.change(findInput, { target: { value: "Tablette" } });
    fireEvent.change(replaceInput, { target: { value: "iPad" } });

    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 1");

    // Replace single match
    fireEvent.click(screen.getByTestId("replace-cell-btn"));

    // Check that Tablette was replaced with iPad in cell input
    const cellA3 = screen.getByLabelText("Ventes A3") as HTMLInputElement;
    expect(cellA3.value).toBe("iPad");

    // Now test Replace All
    fireEvent.change(findInput, { target: { value: "Smartphone" } });
    fireEvent.change(replaceInput, { target: { value: "Phone" } });

    expect(screen.getByTestId("find-matches-counter")).toHaveTextContent("1 sur 2");

    fireEvent.click(screen.getByTestId("replace-all-cells-btn"));

    const cellA2 = screen.getByLabelText("Ventes A2") as HTMLInputElement;
    expect(cellA2.value).toBe("Phone");

    const cellA4 = screen.getByLabelText("Ventes A4") as HTMLInputElement;
    expect(cellA4.value).toBe("Phone Pro");
  });
});
