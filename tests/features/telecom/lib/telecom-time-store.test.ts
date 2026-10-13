import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";

const STORAGE_KEY = "telecom-overview-display-mode-v1";

describe("telecom overview display mode", () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    useTelecomTimeStore.setState({ displayMode: "scorecard" });
  });

  it("saves a mode change made through the shared store", () => {
    useTelecomTimeStore.getState().setDisplayMode("flow", false);

    expect(localStorage.getItem(STORAGE_KEY)).toBe("flow");
  });

  it("restores the last saved mode when the overview opens", () => {
    localStorage.setItem(STORAGE_KEY, "modular");

    useTelecomTimeStore.getState().restoreDisplayMode();

    expect(useTelecomTimeStore.getState().displayMode).toBe("modular");
  });
});

describe("telecom time travel", () => {
  afterEach(() => {
    useTelecomTimeStore.setState({
      isCrossWindowSyncEnabled: true,
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
    });
  });

  it("resets local playback speed with the rest of the time travel state", () => {
    useTelecomTimeStore.setState({
      isCrossWindowSyncEnabled: false,
      selectedHour: 12,
      isPlayingScrubber: true,
      playbackSpeed: 4,
    });

    useTelecomTimeStore.getState().resetTimeTravel();

    expect(useTelecomTimeStore.getState()).toMatchObject({
      selectedHour: null,
      isPlayingScrubber: false,
      playbackSpeed: 1,
    });
  });
});
