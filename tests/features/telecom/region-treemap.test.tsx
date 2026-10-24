import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RegionTreemap } from "@/features/telecom/components/region-treemap";
import type { RegionRow } from "@/features/telecom/types";

describe("Telecom Regional Failure Geo-Map / Treemap Visualization", () => {
  const mockRegions: RegionRow[] = [
    { region: "Tunis", total: 10000, success: 9800, amount: 8500000 }, // 2% failure -> optimal
    { region: "Sfax", total: 6000, success: 5700, amount: 4800000 }, // 5% failure -> warning
    { region: "Sousse", total: 4000, success: 3600, amount: 3200000 }, // 10% failure -> critical
    { region: "Bizerte", total: 2000, success: 1960, amount: 1500000 }, // 2% failure -> optimal
  ];

  it("renders treemap container with header and summary KPI strip", () => {
    render(<RegionTreemap regions={mockRegions} />);

    expect(screen.getByTestId("region-treemap-container")).toBeInTheDocument();
    expect(screen.getByText("Cartographie Régionale & Détection d'Anomalies")).toBeInTheDocument();
    expect(screen.getByText("4 gouvernorats")).toBeInTheDocument();

    // Summary KPIs
    expect(screen.getByText("Volume National Régionalisé")).toBeInTheDocument();
    expect(screen.getByText("Top Pôle Régional")).toBeInTheDocument();
    expect(screen.getAllByText(/Tunis/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Alerte Taux d'Échec Max")).toBeInTheDocument();
    expect(screen.getAllByText(/Sousse/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders region tiles with health status badges and metrics", () => {
    render(<RegionTreemap regions={mockRegions} />);

    expect(screen.getByTestId("treemap-tiles-container")).toBeInTheDocument();

    // Tunis (2% failure -> Optimal)
    const tunisTile = screen.getByTestId("region-tile-Tunis");
    expect(tunisTile).toBeInTheDocument();
    expect(tunisTile).toHaveTextContent("Tunis");
    expect(tunisTile).toHaveTextContent("Optimal");
    expect(tunisTile).toHaveTextContent("98%");

    // Sfax (5% failure -> Vigilance)
    const sfaxTile = screen.getByTestId("region-tile-Sfax");
    expect(sfaxTile).toHaveTextContent("Sfax");
    expect(sfaxTile).toHaveTextContent("Vigilance");
    expect(sfaxTile).toHaveTextContent("95%");

    // Sousse (10% failure -> Alerte Échec)
    const sousseTile = screen.getByTestId("region-tile-Sousse");
    expect(sousseTile).toHaveTextContent("Sousse");
    expect(sousseTile).toHaveTextContent("Alerte Échec");
    expect(sousseTile).toHaveTextContent("90%");
    expect(sousseTile).toHaveTextContent("400"); // 400 failures
  });

  it("switches metric sort order when clicking metric buttons", () => {
    render(<RegionTreemap regions={mockRegions} />);

    // Default metric is volume -> Tunis is first
    const tilesInitial = screen.getAllByTestId(/region-tile-/);
    expect(tilesInitial[0]).toHaveTextContent("Tunis");

    // Switch to failure rate -> Sousse (10% failure) should be first
    fireEvent.click(screen.getByTestId("metric-failure"));
    const tilesFailure = screen.getAllByTestId(/region-tile-/);
    expect(tilesFailure[0]).toHaveTextContent("Sousse");

    // Switch to amount -> Tunis (8.5M) should be first
    fireEvent.click(screen.getByTestId("metric-amount"));
    const tilesAmount = screen.getAllByTestId(/region-tile-/);
    expect(tilesAmount[0]).toHaveTextContent("Tunis");
  });

  it("filters regions using search input and handles empty results", () => {
    render(<RegionTreemap regions={mockRegions} />);

    const searchInput = screen.getByTestId("treemap-search-input");
    fireEvent.change(searchInput, { target: { value: "Bizerte" } });

    expect(screen.getByTestId("region-tile-Bizerte")).toBeInTheDocument();
    expect(screen.queryByTestId("region-tile-Tunis")).not.toBeInTheDocument();

    // Search for non-existent region
    fireEvent.change(searchInput, { target: { value: "NonExistent" } });
    expect(screen.getByTestId("region-treemap-empty")).toBeInTheDocument();
    expect(screen.getByText("Aucun gouvernorat trouvé pour ces critères.")).toBeInTheDocument();
  });

  it("opens in-depth diagnostic drawer when clicking a region tile and closes on close button click", () => {
    const handleSelect = vi.fn();
    render(<RegionTreemap regions={mockRegions} onSelectRegion={handleSelect} />);

    // Click Sousse tile
    fireEvent.click(screen.getByTestId("region-tile-Sousse"));
    expect(handleSelect).toHaveBeenCalledWith("Sousse");

    // In-depth drawer appears
    const drawer = screen.getByTestId("region-detail-drawer");
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveTextContent("Diagnostic Approfondi : Sousse");
    expect(drawer).toHaveTextContent("Déclins & Échecs");
    expect(drawer).toHaveTextContent("400");
    expect(drawer).toHaveTextContent("Recommandation Opérationnelle Réseau");
    expect(drawer).toHaveTextContent("passerelles USSD locales");

    // Click close button
    fireEvent.click(screen.getByTestId("region-detail-close"));
    expect(screen.queryByTestId("region-detail-drawer")).not.toBeInTheDocument();
    expect(handleSelect).toHaveBeenCalledWith(null);
  });
});
