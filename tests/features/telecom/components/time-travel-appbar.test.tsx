import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TimeTravelAppbarWidget } from "@/features/telecom/components/time-travel-appbar";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";

beforeEach(() => {
  vi.useFakeTimers();
  useTelecomTimeStore.setState({ selectedHour: null, isPlayingScrubber: false, playbackSpeed: 1 });
});

afterEach(() => {
  vi.useRealTimers();
});

it("advances playback when the compact appbar is the mounted time control", () => {
  render(
    <TimeTravelAppbarWidget
      hourly={[{ hour: 8, total: 1, success: 1, declined: 0, amount: 10 }]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Rejouer" }));

  act(() => vi.advanceTimersByTime(1000));

  expect(useTelecomTimeStore.getState().selectedHour).toBe(8);
});

it("opens a date and hour picker without offering unavailable dates", () => {
  vi.useRealTimers();
  const onReplayDateChange = vi.fn();
  render(
    <TimeTravelAppbarWidget
      replayDate="2026-04-30"
      replayDates={["2026-04-28", "2026-04-30"]}
      onReplayDateChange={onReplayDateChange}
      totalTransactions={30}
      hourly={[{ hour: 13, total: 20, success: 16, declined: 4, amount: 160 }]}
    />,
  );

  expect(screen.getByRole("button", { name: /30 avr.*jour complet/i })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /30 avr.*jour complet/i }));

  const dateSelect = screen.getByRole("combobox", { name: "Date du rejeu" });
  expect(screen.getAllByRole("button", { name: /13h/ })).toHaveLength(1);
  expect(Array.from(dateSelect.querySelectorAll("option"), (option) => option.value)).toEqual([
    "",
    "2026-04-28",
    "2026-04-30",
  ]);
  fireEvent.change(dateSelect, { target: { value: "2026-04-28" } });
  expect(onReplayDateChange).toHaveBeenCalledWith("2026-04-28");

  fireEvent.change(screen.getByRole("slider", { name: "Heure du rejeu" }), {
    target: { value: "13" },
  });
  expect(useTelecomTimeStore.getState().selectedHour).toBe(13);
  fireEvent.click(screen.getByRole("button", { name: "Jour complet" }));
  expect(useTelecomTimeStore.getState().selectedHour).toBeNull();
});

it("defaults to all dates and renders the modern combobox dropdown with search and options", () => {
  vi.useRealTimers();
  const onReplayDateChange = vi.fn();
  render(
    <TimeTravelAppbarWidget
      replayDate={null}
      replayDates={["2026-04-28", "2026-04-29", "2026-04-30", "2026-05-01", "2026-05-02"]}
      onReplayDateChange={onReplayDateChange}
      totalTransactions={100}
      hourly={[{ hour: 10, total: 50, success: 48, declined: 2, amount: 500 }]}
    />,
  );

  // Appbar button should show "Toutes dates · Jour complet"
  const mainTrigger = screen.getByRole("button", { name: /toutes dates.*jour complet/i });
  expect(mainTrigger).toBeInTheDocument();
  fireEvent.click(mainTrigger);

  // Combobox trigger should show "Toutes dates" and "Global"
  const comboboxButton = screen.getByRole("button", { name: /toutes dates.*global/i });
  expect(comboboxButton).toBeInTheDocument();

  // Open the modern combobox dropdown
  fireEvent.click(comboboxButton);

  const listbox = screen.getByRole("listbox", { name: "Dates du rejeu" });
  expect(listbox).toBeInTheDocument();

  // Should have "Toutes dates" option and all date options
  const allDatesOption = screen.getByRole("option", { name: /toutes dates.*global/i });
  expect(allDatesOption).toBeInTheDocument();

  // Search input should be present (more than 4 dates)
  const searchInput = screen.getByPlaceholderText("Filtrer une date…");
  expect(searchInput).toBeInTheDocument();

  // Type in search filter
  fireEvent.change(searchInput, { target: { value: "30" } });
  const option30 = within(listbox).getByRole("option", { name: /30 avr/i });
  expect(option30).toBeInTheDocument();

  // Clicking an option triggers callback
  fireEvent.click(option30);
  expect(onReplayDateChange).toHaveBeenCalledWith("2026-04-30");
});
