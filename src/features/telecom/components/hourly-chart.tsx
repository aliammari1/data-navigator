"use client";

import { memo, useMemo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { buildHourlyChartOption } from "@/features/telecom/lib/chart-options";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export const HourlyChart = memo(function HourlyChart({
  data,
  highlightHour,
}: {
  data: Types.HourlyRow[];
  highlightHour?: number | null;
}) {
  const storeHour = useTelecomTimeStore((s) => s.selectedHour);
  const activeHour = highlightHour !== undefined ? highlightHour : storeHour;
  const option = useMemo(() => buildHourlyChartOption(data, activeHour), [data, activeHour]);
  return <EChart option={option} height={200} />;
});
