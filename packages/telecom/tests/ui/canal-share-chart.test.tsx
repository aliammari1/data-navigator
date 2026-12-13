import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CanalSummary } from "../../src/domain/types";
import { CanalShareChart } from "../../src/ui/components/canal-share-chart";

// Mock EChart to avoid canvas rendering during unit tests
vi.mock("@dn/visualization/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dn/visualization/ui")>()),
  EChart: () => <div data-testid="echart-mock" />,
}));

describe("CanalShareChart Drilldown & Revenue/Volume View", () => {
  const mockCanals: CanalSummary[] = [
    {
      key: "bill_payment",
      label: "Paiement de Factures",
      color: "#2563eb",
      bgColor: "#eff6ff",
      borderColor: "#bfdbfe",
      total: 50000,
      success: 48000,
      declined: 2000,
      refund: 0,
      instance: 0,
      submitted: 50000,
      amount: 1500000,
      successRate: 96,
      avgAmount: 30,
      share: 50,
      icon: () => null,
    },
    {
      key: "voice_mobile_ttcash",
      label: "Mobile TTCash",
      color: "#16a34a",
      bgColor: "#f0fdf4",
      borderColor: "#bbf7d0",
      total: 30000,
      success: 28500,
      declined: 1500,
      refund: 0,
      instance: 0,
      submitted: 30000,
      amount: 2500000, // Higher revenue than bill_payment
      successRate: 95,
      avgAmount: 83.33,
      share: 30,
      icon: () => null,
    },
    {
      key: "data_sabba",
      label: "Internet Sabba",
      color: "#9333ea",
      bgColor: "#faf5ff",
      borderColor: "#e9d5ff",
      total: 20000,
      success: 19600,
      declined: 400,
      refund: 0,
      instance: 0,
      submitted: 20000,
      amount: 1000000,
      successRate: 98,
      avgAmount: 50,
      share: 20,
      icon: () => null,
    },
  ];

  it("renders empty state when no canals provided", () => {
    render(<CanalShareChart canals={[]} />);
    expect(screen.getByText("Aucun canal disponible")).toBeInTheDocument();
  });

  it("renders volume mode by default and displays top leader by volume", () => {
    render(<CanalShareChart canals={mockCanals} />);

    // Mode buttons exist
    const volBtn = screen.getByTestId("mode-volume-btn");
    const revBtn = screen.getByTestId("mode-revenue-btn");
    expect(volBtn).toBeInTheDocument();
    expect(revBtn).toBeInTheDocument();

    // Top volume leader is bill_payment (50 000 tx)
    const leaderBadge = screen.getByTestId("leading-canal-badge");
    expect(leaderBadge).toBeInTheDocument();
    expect(leaderBadge).toHaveTextContent("Leader : Paiement de Factures");
    expect(leaderBadge).toHaveTextContent("50 %");
    expect(leaderBadge).toHaveTextContent("50 000 tx");

    // All channel pills are present
    expect(screen.getByTestId("channel-chip-bill_payment")).toBeInTheDocument();
    expect(screen.getByTestId("channel-chip-voice_mobile_ttcash")).toBeInTheDocument();
    expect(screen.getByTestId("channel-chip-data_sabba")).toBeInTheDocument();

    // EChart mock is rendered
    expect(screen.getByTestId("echart-mock")).toBeInTheDocument();
  });

  it("switches to revenue mode and recalculates leader by revenue", () => {
    render(<CanalShareChart canals={mockCanals} />);

    const revBtn = screen.getByTestId("mode-revenue-btn");
    fireEvent.click(revBtn);

    // In revenue mode, Mobile TTCash has the highest amount (2.5M TND)
    const leaderBadge = screen.getByTestId("leading-canal-badge");
    expect(leaderBadge).toHaveTextContent("Leader : Mobile TTCash");
    expect(leaderBadge).toHaveTextContent("2,5 M TND");
  });

  it("filters chart to isolate a channel when clicking its chip, and resets on Tous les canaux", () => {
    render(<CanalShareChart canals={mockCanals} />);

    // Reset button should not exist initially
    expect(screen.queryByTestId("reset-channel-filter")).not.toBeInTheDocument();

    // Click on voice_mobile_ttcash chip
    const mobileChip = screen.getByTestId("channel-chip-voice_mobile_ttcash");
    fireEvent.click(mobileChip);

    // Reset button appears
    const resetBtn = screen.getByTestId("reset-channel-filter");
    expect(resetBtn).toBeInTheDocument();
    expect(resetBtn).toHaveTextContent("Tous les canaux");

    // Click reset
    fireEvent.click(resetBtn);
    expect(screen.queryByTestId("reset-channel-filter")).not.toBeInTheDocument();
  });
});
