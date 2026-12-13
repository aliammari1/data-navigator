"use client";

import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import { useOverviewTabMount } from "./use-overview-tab-mount";

export function useOverviewTabDisplayMode() {
  useOverviewTabMount();
  const displayMode = useTelecomTimeStore((s) => s.displayMode);
  const setDisplayMode = useTelecomTimeStore((s) => s.setDisplayMode);
  return { displayMode, setDisplayMode };
}
