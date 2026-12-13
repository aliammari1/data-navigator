import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTelecomTimeStore } from "../../src/domain/telecom-time-store";
import type { HourlyRow } from "../../src/domain/types";
import { HourlyChart } from "../../src/ui/components/hourly-chart";

// Mock EChart to avoid canvas rendering during unit test
vi.mock("@dn/visualization/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dn/visualization/ui")>()),
  EChart: () => <div data-testid="echart-mock" />,
}));

describe("HourlyChart Peak Hour Markers & Activity Badges", () => {
  const mockHourlyData: HourlyRow[] = [
    { hour: 8, total: 1000, success: 950, declined: 50, amount: 5000 },
    { hour: 14, total: 50000, success: 48000, declined: 2000, amount: 250000 }, // Peak Volume (50k)
    { hour: 19, total: 20000, success: 15000, declined: 5000, amount: 100000 }, // Peak Failure (5k)
    { hour: 22, total: 500, success: 480, declined: 20, amount: 2500 },
  ];

  beforeEach(() => {
    useTelecomTimeStore.setState({ selectedHour: null });
  });

  it("identifies and displays peak volume hour and peak failure hour badges", () => {
    render(<HourlyChart data={mockHourlyData} />);

    expect(screen.getByTestId("hourly-chart-container")).toBeInTheDocument();

    const peakVol = screen.getByTestId("peak-volume-badge");
    expect(peakVol).toBeInTheDocument();
    expect(peakVol).toHaveTextContent("Heure de pointe : 14h");
    expect(peakVol).toHaveTextContent("50 000 tx");

    const peakFail = screen.getByTestId("peak-failure-badge");
    expect(peakFail).toBeInTheDocument();
    expect(peakFail).toHaveTextContent("Pic d'échecs : 19h");
    expect(peakFail).toHaveTextContent("5 000 refus");

    // Average volume display
    expect(screen.getByText(/Moyenne 24h :/)).toBeInTheDocument();
  });

  it("filters the dashboard to the peak volume hour when clicking the peak volume badge", () => {
    render(<HourlyChart data={mockHourlyData} />);

    const peakVol = screen.getByTestId("peak-volume-badge");
    fireEvent.click(peakVol);

    // Selected hour in store is now 14
    expect(useTelecomTimeStore.getState().selectedHour).toBe(14);
    expect(screen.getByText("14h00 – 14h59 :")).toBeInTheDocument();
    expect(screen.getByTestId("reset-hour-filter-btn")).toBeInTheDocument();

    // Clicking it again toggles it off
    fireEvent.click(peakVol);
    expect(useTelecomTimeStore.getState().selectedHour).toBeNull();
  });

  it("resets hour selection when clicking Toute la journée", () => {
    useTelecomTimeStore.setState({ selectedHour: 19 });

    render(<HourlyChart data={mockHourlyData} />);

    expect(screen.getByText("19h00 – 19h59 :")).toBeInTheDocument();

    const resetBtn = screen.getByTestId("reset-hour-filter-btn");
    fireEvent.click(resetBtn);

    expect(useTelecomTimeStore.getState().selectedHour).toBeNull();
  });

  it("gracefully handles empty dataset without crashing", () => {
    render(<HourlyChart data={[]} />);

    expect(screen.getByTestId("hourly-chart-container")).toBeInTheDocument();
    expect(screen.queryByTestId("peak-volume-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("peak-failure-badge")).not.toBeInTheDocument();
  });
});
