"use client";

import { memo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { revenuePieChartModel } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";

export const AmountPieChart = memo(function AmountPieChart({
  canals,
}: {
  canals: Types.CanalSummary[];
}) {
  const { option } = revenuePieChartModel(canals);
  return <EChart option={option} height={220} />;
});
