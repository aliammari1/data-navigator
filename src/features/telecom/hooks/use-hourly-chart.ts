"use client";

import { hourlyChartOption } from "@/features/telecom/lib/chart-view-models";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export function useHourlyChartOption(data: Types.HourlyRow[], highlightHour?: number | null) {
  const storeHour = useTelecomTimeStore((s) => s.selectedHour);
  const activeHour = highlightHour !== undefined ? highlightHour : storeHour;
  return hourlyChartOption(data, activeHour);
}
