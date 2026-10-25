"use client";

import { useOverviewTabMount } from "@/features/telecom/hooks/use-overview-tab-mount";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";

export function useOverviewTabDisplayMode() {
  useOverviewTabMount();
  const displayMode = useTelecomTimeStore((s) => s.displayMode);
  const setDisplayMode = useTelecomTimeStore((s) => s.setDisplayMode);
  return { displayMode, setDisplayMode };
}
