import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TelecomSLABanner } from "@/features/telecom/components/telecom-sla-banner";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

describe("Milestone 43: Telecom Hourly SLA Anomaly Notification Center Banner", () => {
  const healthyHourly: Types.HourlyRow[] = [
    {
      hour: 0,
      total: 100,
      success: 98,
      declined: 2,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 2000,
    },
    {
      hour: 8,
      total: 2000,
      success: 1960,
      declined: 40,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 50000,
    },
    {
      hour: 14,
      total: 5000,
      success: 4900,
      declined: 100,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 120000,
    },
  ];

  const breachedHourly: Types.HourlyRow[] = [
    {
      hour: 0,
      total: 100,
      success: 98,
      declined: 2,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 2000,
    },
    {
      hour: 8,
      total: 2000,
      success: 1960,
      declined: 40,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 50000,
    },
    {
      hour: 14,
      total: 10000,
      success: 8000,
      declined: 2000,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 300000,
    }, // 80% (Critical)
    {
      hour: 18,
      total: 4000,
      success: 3680,
      declined: 320,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 95000,
    }, // 92% (Warning)
  ];

  beforeEach(() => {
    useTelecomTimeStore.setState({
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
    });
  });

  it("renders healthy badge when all hours meet or exceed SLA target (≥95%)", () => {
    render(<TelecomSLABanner hourly={healthyHourly} />);

    expect(screen.getByTestId("sla-healthy-badge")).toBeInTheDocument();
    expect(screen.getByTestId("sla-healthy-badge")).toHaveTextContent("SLA 24h Respecté");
    expect(screen.queryByTestId("telecom-sla-anomaly-banner")).not.toBeInTheDocument();
  });

  it("detects SLA violations and displays critical anomaly alert banner", () => {
    render(<TelecomSLABanner hourly={breachedHourly} />);

    expect(screen.getByTestId("telecom-sla-anomaly-banner")).toBeInTheDocument();
    expect(screen.getByTestId("sla-severity-badge")).toHaveTextContent("Violation SLA Critique");

    // 2 hours under SLA: 14h (80%) and 18h (92%)
    expect(screen.getByText(/2 heures sous la cible de 95%/i)).toBeInTheDocument();

    // Worst breach highlighted is 14h
    expect(screen.getByText("14h00 – 14h59")).toBeInTheDocument();
    expect(screen.getAllByText(/80%/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/-15\.0 pts/i)).toBeInTheDocument();
  });

  it("navigates directly to the worst breach hour in the simulator via jump button", () => {
    render(<TelecomSLABanner hourly={breachedHourly} />);

    const jumpBtn = screen.getByTestId("jump-to-sla-breach-btn");
    expect(jumpBtn).toBeInTheDocument();
    expect(jumpBtn).toHaveTextContent(/Inspecter 14h dans le simulateur/i);

    fireEvent.click(jumpBtn);

    // Selected hour in telecom time store should now be 14
    expect(useTelecomTimeStore.getState().selectedHour).toBe(14);
  });

  it("allows selecting other compromised hours via breach chips", () => {
    render(<TelecomSLABanner hourly={breachedHourly} />);

    const chip18 = screen.getByTestId("sla-breach-chip-18");
    expect(chip18).toBeInTheDocument();
    expect(chip18).toHaveTextContent("18h");
    expect(chip18).toHaveTextContent("92%");

    fireEvent.click(chip18);
    expect(useTelecomTimeStore.getState().selectedHour).toBe(18);

    // Clicking again deselects (toggles off)
    fireEvent.click(chip18);
    expect(useTelecomTimeStore.getState().selectedHour).toBeNull();
  });

  it("dismisses the banner when user clicks dismiss button", () => {
    render(<TelecomSLABanner hourly={breachedHourly} />);

    expect(screen.getByTestId("telecom-sla-anomaly-banner")).toBeInTheDocument();

    const dismissBtn = screen.getByTestId("dismiss-sla-banner-btn");
    fireEvent.click(dismissBtn);

    expect(screen.queryByTestId("telecom-sla-anomaly-banner")).not.toBeInTheDocument();
  });

  it("respects custom SLA target threshold (e.g. 99%)", () => {
    // Under 99% SLA, hour 0 (98%) and hour 8 (98%) are also breaches
    render(<TelecomSLABanner hourly={healthyHourly} slaTarget={99} />);

    expect(screen.getByTestId("telecom-sla-anomaly-banner")).toBeInTheDocument();
    expect(screen.getByText(/sous la cible de 99%/i)).toBeInTheDocument();
  });
});
