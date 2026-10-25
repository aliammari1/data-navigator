"use client";

import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";

export function useOverviewCanalSelection() {
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);
  const setDisplayMode = useTelecomTimeStore((s) => s.setDisplayMode);
  return { selectedCanalId, setSelectedCanalId, setDisplayMode };
}

export function useOverviewFlowCanalSelection() {
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);
  return { selectedCanalId, setSelectedCanalId };
}

export function useTelecomSelectedHour() {
  return useTelecomTimeStore((s) => s.selectedHour);
}

export function useSimulatedSlaMap() {
  return useTelecomTimeStore((s) => s.simulatedSlaMap);
}
