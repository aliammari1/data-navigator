"use client";

import { EChart } from "@dn/visualization/ui";
import { memo } from "react";
import { successRateTrendChartOption } from "../../domain/telecom-presentation";
import type * as Types from "../../domain/types";

export const SuccessRateTrendChart = memo(function SuccessRateTrendChart({
  canals,
}: {
  canals: Types.CanalSummary[];
}) {
  return <EChart option={successRateTrendChartOption(canals)} height={240} />;
});
