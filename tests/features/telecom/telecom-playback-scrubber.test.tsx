import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TelecomPlaybackScrubber } from "@/features/telecom/components/telecom-playback-scrubber";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

describe("Telecom Anomaly Time Scrubbing & Playback Simulator", () => {
  const sampleHourly: Types.HourlyRow[] = [
    {
      hour: 0,
      total: 100,
      success: 95,
      declined: 5,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 2000,
    },
    {
      hour: 8,
      total: 5000,
      success: 4800,
      declined: 200,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 120000,
    },
    {
      hour: 14,
      total: 12000,
      success: 9600,
      declined: 2400,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 350000,
    }, // 20% declined (critical anomaly)
    {
      hour: 20,
      total: 3000,
      success: 2800,
      declined: 200,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 80000,
    },
  ];

  beforeEach(() => {
    useTelecomTimeStore.setState({
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
    });
  });

  it("renders all 24 hours in the timeline track with whole-day summary", () => {
    render(<TelecomPlaybackScrubber hourly={sampleHourly} />);

    expect(screen.getByTestId("telecom-playback-scrubber")).toBeInTheDocument();
    expect(screen.getByTestId("playback-scrubber-track")).toBeInTheDocument();

    // Check hour bars exist for 0, 8, 14, 20 and others
    for (let h = 0; h < 24; h++) {
      expect(screen.getByTestId(`scrubber-hour-bar-${h}`)).toBeInTheDocument();
    }

    const badge = screen.getByTestId("playback-active-hour-badge");
    expect(badge).toHaveTextContent("Journée entière");

    // Total day volume: 100 + 5000 + 12000 + 3000 = 20,100
    expect(screen.getByTestId("summary-volume")).toHaveTextContent("20 100 tx");
  });

  it("scrubs to a specific hour on bar click and updates metrics summary", () => {
    render(<TelecomPlaybackScrubber hourly={sampleHourly} />);

    const bar14 = screen.getByTestId("scrubber-hour-bar-14");
    fireEvent.click(bar14);

    expect(useTelecomTimeStore.getState().selectedHour).toBe(14);
    expect(screen.getByTestId("playback-active-hour-badge")).toHaveTextContent("14h00 – 14h59");

    // Check hourly metrics for hour 14
    expect(screen.getByTestId("summary-volume")).toHaveTextContent("12 000 tx");
    expect(screen.getByTestId("summary-declined")).toHaveTextContent("2 400 refus");
    expect(screen.getByTestId("summary-success")).toHaveTextContent("80%");

    // Check critical anomaly indicator for 20% failure
    expect(screen.getByTestId("summary-status-badge")).toHaveTextContent("Incident critique");
  });

  it("handles play/pause toggle and playback speed changes", () => {
    render(<TelecomPlaybackScrubber hourly={sampleHourly} />);

    const playBtn = screen.getByTestId("playback-toggle-play");
    expect(playBtn).toHaveAttribute("title", "Lancer le rejeu automatique");

    fireEvent.click(playBtn);
    expect(useTelecomTimeStore.getState().isPlayingScrubber).toBe(true);
    expect(playBtn).toHaveAttribute("title", "Mettre en pause");

    // Speed selector 2x and 4x
    const speed2Btn = screen.getByTestId("playback-speed-2");
    fireEvent.click(speed2Btn);
    expect(useTelecomTimeStore.getState().playbackSpeed).toBe(2);

    const speed4Btn = screen.getByTestId("playback-speed-4");
    fireEvent.click(speed4Btn);
    expect(useTelecomTimeStore.getState().playbackSpeed).toBe(4);
  });

  it("steps hour forward/backward and resets to whole day", () => {
    render(<TelecomPlaybackScrubber hourly={sampleHourly} />);

    // Select hour 8
    fireEvent.click(screen.getByTestId("scrubber-hour-bar-8"));
    expect(useTelecomTimeStore.getState().selectedHour).toBe(8);

    // Step next -> 9
    fireEvent.click(screen.getByTestId("playback-step-next"));
    expect(useTelecomTimeStore.getState().selectedHour).toBe(9);

    // Step prev -> 8
    fireEvent.click(screen.getByTestId("playback-step-prev"));
    expect(useTelecomTimeStore.getState().selectedHour).toBe(8);

    // Reset button
    const resetBtn = screen.getByTestId("playback-reset-hour");
    fireEvent.click(resetBtn);
    expect(useTelecomTimeStore.getState().selectedHour).toBeNull();
    expect(screen.getByTestId("playback-active-hour-badge")).toHaveTextContent("Journée entière");
  });
});
