"use client";

import { memo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { successRateTrendChartOption } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";

export const SuccessRateTrendChart = memo(function SuccessRateTrendChart({
  canals,
}: {
  canals: Types.CanalSummary[];
}) {
  return <EChart option={successRateTrendChartOption(canals)} height={240} />;
});
