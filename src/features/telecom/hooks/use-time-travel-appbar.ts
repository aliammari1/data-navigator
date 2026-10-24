"use client";

import { useMemo } from "react";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import { timeTravelSummary } from "@/features/telecom/lib/telecom-view-models";
import type * as Types from "@/features/telecom/types";

export function useTimeTravelAppbar(
  hourly: Types.HourlyRow[],
  totalTransactions: number,
  replayLoading: boolean,
  replayError: string | null,
) {
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const isPlayingScrubber = useTelecomTimeStore((s) => s.isPlayingScrubber);
  const playbackSpeed = useTelecomTimeStore((s) => s.playbackSpeed);
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const simulatedSlaMap = useTelecomTimeStore((s) => s.simulatedSlaMap);
  const peerCount = useTelecomTimeStore((s) => s.peerCount);
  const isCrossWindowSyncEnabled = useTelecomTimeStore((s) => s.isCrossWindowSyncEnabled);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const setIsPlayingScrubber = useTelecomTimeStore((s) => s.setIsPlayingScrubber);
  const togglePlayScrubber = useTelecomTimeStore((s) => s.togglePlayScrubber);
  const stepHour = useTelecomTimeStore((s) => s.stepHour);
  const setPlaybackSpeed = useTelecomTimeStore((s) => s.setPlaybackSpeed);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);
  const resetSimulatedSla = useTelecomTimeStore((s) => s.resetSimulatedSla);
  const resetTimeTravel = useTelecomTimeStore((s) => s.resetTimeTravel);

  const summary = useMemo(
    () => timeTravelSummary(hourly, selectedHour, totalTransactions),
    [hourly, selectedHour, totalTransactions],
  );

  const simulatedCount = Object.keys(simulatedSlaMap).length;
  const replayUnavailable = replayLoading || Boolean(replayError) || hourly.length === 0;

  const selectHour = (hour: number | null) => {
    setIsPlayingScrubber(false);
    setSelectedHour(hour);
  };

  return {
    selectedHour,
    isPlayingScrubber,
    playbackSpeed,
    selectedCanalId,
    simulatedSlaMap,
    peerCount,
    isCrossWindowSyncEnabled,
    setSelectedHour,
    setIsPlayingScrubber,
    togglePlayScrubber,
    stepHour,
    setPlaybackSpeed,
    setSelectedCanalId,
    resetSimulatedSla,
    resetTimeTravel,
    ...summary,
    simulatedCount,
    replayUnavailable,
    selectHour,
  };
}
