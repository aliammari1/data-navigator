import {
  buildCanalHeatmapOption,
  buildCanalShareOption,
  buildHourlyChartOption,
  buildRevenuePieOption,
  buildStatusDonutOption,
  buildSuccessRateTrendOption,
} from "@/features/telecom/lib/chart-options";
import { revenuePieSegments } from "@/features/telecom/lib/revenue-presentation";
import { successGaugeGeometry } from "@/features/telecom/lib/telecom-view-models";
import type * as Types from "@/features/telecom/types";

export function hourlyChartOption(data: Types.HourlyRow[], activeHour: number | null) {
  return buildHourlyChartOption(data, activeHour);
}

export function revenuePieChartModel(canals: Types.CanalSummary[]) {
  const grouped = revenuePieSegments(canals);
  return { grouped, option: buildRevenuePieOption(grouped) };
}

export function successRateTrendChartOption(canals: Types.CanalSummary[]) {
  return buildSuccessRateTrendOption(canals);
}

export function statusDonutChartOption(data: Types.StatusRow[]) {
  return buildStatusDonutOption(data);
}

export function canalShareChartOption(canals: Types.CanalSummary[]) {
  return buildCanalShareOption(canals);
}

export function successGaugeChartModel(rate: number, size = 80) {
  return successGaugeGeometry(rate, size);
}

export function canalHeatmapChartModel(data: Types.CanalHourCell[], viewMode: "volume" | "rate") {
  const canalCount = new Set(data.map((c) => c.canal)).size;
  return {
    canalCount,
    option: buildCanalHeatmapOption(data, viewMode),
    height: Math.max(canalCount * 28 + 50, 200),
  };
}
