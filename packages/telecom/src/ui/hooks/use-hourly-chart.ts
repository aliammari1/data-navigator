"use client";

import { hourlyChartOption } from "../../domain/chart-view-models";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type * as Types from "../../domain/types";

export function useHourlyChartOption(data: Types.HourlyRow[], highlightHour?: number | null) {
  const storeHour = useTelecomTimeStore((s) => s.selectedHour);
  const activeHour = highlightHour !== undefined ? highlightHour : storeHour;
  return hourlyChartOption(data, activeHour);
}
