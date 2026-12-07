"use client";

import { useCallback, useState } from "react";
import {
  type AnalyticsSnapshotHistoryMeta,
  listAnalyticsSnapshotMeta,
} from "../../domain/analytics-sqlite-snapshot";

export function useTelecomAnalyticsHistory() {
  const [analyticsHistory, setAnalyticsHistory] = useState<AnalyticsSnapshotHistoryMeta[]>([]);

  const refreshAnalyticsHistory = useCallback(async () => {
    setAnalyticsHistory(await listAnalyticsSnapshotMeta());
  }, []);

  return { analyticsHistory, refreshAnalyticsHistory };
}
