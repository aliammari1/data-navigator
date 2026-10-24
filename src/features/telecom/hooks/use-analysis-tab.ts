"use client";

import { useMemo, useState } from "react";
import {
  buildHourlyHighlights,
  selectAnalysisChannels,
} from "@/features/telecom/lib/analysis-view-model";
import { REVENUE_GROUPS } from "@/features/telecom/lib/revenue-groups";
import type * as Types from "@/features/telecom/types";

export function useAnalysisTab(hourly: Types.HourlyRow[], kpi: Types.KPISummary) {
  const groupNames = Object.keys(REVENUE_GROUPS) as string[];
  const [top50View, setTop50View] = useState<"source" | "destination">("source");
  const [selectedGroup, setSelectedGroup] = useState<string>(groupNames[0]);
  const [selectedL3, setSelectedL3] = useState<string>("all");
  const [selectedL4, setSelectedL4] = useState<string>("all");
  const [selectedL5, setSelectedL5] = useState<string>("all");
  const [selectedDetail, setSelectedDetail] = useState<number | null>(null);
  const [topLimit, setTopLimit] = useState(50);

  const channelSelection = useMemo(
    () => selectAnalysisChannels(selectedGroup, selectedL3, selectedL4, selectedL5, selectedDetail),
    [selectedGroup, selectedL3, selectedL4, selectedL5, selectedDetail],
  );

  const hourlyStats = useMemo(() => buildHourlyHighlights(hourly, kpi), [hourly, kpi]);

  return {
    revenueGroups: REVENUE_GROUPS,
    groupNames,
    top50View,
    setTop50View,
    selectedGroup,
    setSelectedGroup,
    selectedL3,
    setSelectedL3,
    selectedL4,
    setSelectedL4,
    selectedL5,
    setSelectedL5,
    selectedDetail,
    setSelectedDetail,
    topLimit,
    setTopLimit,
    hourlyStats,
    ...channelSelection,
  };
}
