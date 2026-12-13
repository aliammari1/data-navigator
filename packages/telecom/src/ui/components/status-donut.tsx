"use client";

import { EChart } from "@dn/visualization/ui";
import { memo } from "react";
import { statusDonutChartOption } from "../../domain/telecom-presentation";
import type * as Types from "../../domain/types";

export const StatusDonut = memo(function StatusDonut({
  data,
  total: _total,
}: {
  data: Types.StatusRow[];
  total: number;
}) {
  return <EChart option={statusDonutChartOption(data)} height={220} />;
});
