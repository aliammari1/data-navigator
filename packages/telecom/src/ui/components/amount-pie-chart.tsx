"use client";

import { EChart } from "@dn/visualization/ui";
import { memo } from "react";
import { revenuePieChartModel } from "../../domain/telecom-presentation";
import type * as Types from "../../domain/types";

export const AmountPieChart = memo(function AmountPieChart({
  canals,
}: {
  canals: Types.CanalSummary[];
}) {
  const { option } = revenuePieChartModel(canals);
  return <EChart option={option} height={220} />;
});
