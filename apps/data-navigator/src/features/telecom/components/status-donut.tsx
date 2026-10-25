"use client";

import { memo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { statusDonutChartOption } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";

export const StatusDonut = memo(function StatusDonut({
  data,
  total: _total,
}: {
  data: Types.StatusRow[];
  total: number;
}) {
  return <EChart option={statusDonutChartOption(data)} height={220} />;
});
