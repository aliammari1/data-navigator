import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  type HeatmapMatrixCell,
  HourlyHeatmapMatrix,
} from "@/features/telecom/components/hourly-heatmap-matrix";

describe("HourlyHeatmapMatrix 7x24 Weekly Grid", () => {
  const sampleCells: HeatmapMatrixCell[] = [
    { day: 1, hour: 9, total: 1000, success: 950, declined: 50 },
    { day: 2, hour: 14, total: 8500, success: 8200, declined: 300 }, // Peak Volume: Mardi 14h (8500 tx)
    { day: 5, hour: 20, total: 4000, success: 2800, declined: 1200 }, // Peak Declined: Vendredi 20h (1200 refus · 30%)
    { day: 7, hour: 2, total: 200, success: 190, declined: 10 },
  ];

  it("renders the 7x24 matrix container and day labels", () => {
    render(<HourlyHeatmapMatrix cells={sampleCells} />);

    expect(screen.getByTestId("hourly-heatmap-matrix-container")).toBeInTheDocument();
    expect(screen.getByText("Matrice Hebdomadaire (7j × 24h)")).toBeInTheDocument();

    // Days Lun, Mar, Mer, Jeu, Ven, Sam, Dim
    expect(screen.getByText("Lun")).toBeInTheDocument();
    expect(screen.getByText("Mar")).toBeInTheDocument();
    expect(screen.getByText("Ven")).toBeInTheDocument();
    expect(screen.getByText("Dim")).toBeInTheDocument();
  });

  it("identifies and displays peak volume cell and peak incident cell badges", () => {
    render(<HourlyHeatmapMatrix cells={sampleCells} />);

    const peakVol = screen.getByTestId("peak-volume-cell-badge");
    expect(peakVol).toBeInTheDocument();
    expect(peakVol).toHaveTextContent("Pic volume : Mardi à 14h");
    expect(peakVol).toHaveTextContent("8 500 tx");

    const peakDec = screen.getByTestId("peak-declined-cell-badge");
    expect(peakDec).toBeInTheDocument();
    expect(peakDec).toHaveTextContent("Pic refus : Vendredi à 20h");
    expect(peakDec).toHaveTextContent("1 200 échecs");
  });

  it("switches metrics between Volume, Échecs, and Taux échec %", () => {
    render(<HourlyHeatmapMatrix cells={sampleCells} />);

    const volBtn = screen.getByTestId("matrix-metric-volume");
    const decBtn = screen.getByTestId("matrix-metric-declined");
    const rateBtn = screen.getByTestId("matrix-metric-rate");

    expect(volBtn).toBeInTheDocument();
    expect(decBtn).toBeInTheDocument();
    expect(rateBtn).toBeInTheDocument();

    // Switch to Échecs
    fireEvent.click(decBtn);
    // Switch to Taux échec %
    fireEvent.click(rateBtn);
    // Switch back to Volume
    fireEvent.click(volBtn);
  });

  it("inspects cell on click and shows detail bar with counts and rates", () => {
    const onCellClickMock = vi.fn();
    render(<HourlyHeatmapMatrix cells={sampleCells} onCellClick={onCellClickMock} />);

    // Inspector bar shouldn't be visible before selection
    expect(screen.queryByTestId("heatmap-cell-inspector")).not.toBeInTheDocument();

    // Click cell Mardi 14h
    const cell = screen.getByTestId("heatmap-cell-2-14");
    fireEvent.click(cell);

    expect(onCellClickMock).toHaveBeenCalledWith(2, 14);

    const inspector = screen.getByTestId("heatmap-cell-inspector");
    expect(inspector).toBeInTheDocument();
    expect(inspector).toHaveTextContent("Mardi à 14h00 – 14h59");
    expect(inspector).toHaveTextContent("Total : 8 500 tx");
    expect(inspector).toHaveTextContent("Succès : 8 200");
    expect(inspector).toHaveTextContent("Échecs : 300");

    // Reset button appears
    const resetBtn = screen.getByTestId("reset-matrix-filter");
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);

    expect(screen.queryByTestId("heatmap-cell-inspector")).not.toBeInTheDocument();
  });

  it("selects cell when clicking peak badges", () => {
    const onCellClickMock = vi.fn();
    render(<HourlyHeatmapMatrix cells={sampleCells} onCellClick={onCellClickMock} />);

    // Click peak declined badge
    const peakDec = screen.getByTestId("peak-declined-cell-badge");
    fireEvent.click(peakDec);

    expect(onCellClickMock).toHaveBeenCalledWith(5, 20);

    const inspector = screen.getByTestId("heatmap-cell-inspector");
    expect(inspector).toHaveTextContent("Vendredi à 20h00 – 20h59");
    expect(inspector).toHaveTextContent("Échecs : 1 200");
  });
});
