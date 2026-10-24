"use client";

import { useCallback, useState } from "react";
import {
  type AnalyticsSnapshotHistoryMeta,
  listAnalyticsSnapshotMeta,
} from "@/features/telecom/lib/analytics-sqlite-snapshot";

export function useTelecomAnalyticsHistory() {
  const [analyticsHistory, setAnalyticsHistory] = useState<AnalyticsSnapshotHistoryMeta[]>([]);

  const refreshAnalyticsHistory = useCallback(async () => {
    setAnalyticsHistory(await listAnalyticsSnapshotMeta());
  }, []);

  return { analyticsHistory, refreshAnalyticsHistory };
}
