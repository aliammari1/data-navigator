"use client";

import { useEffect, useMemo, useState } from "react";
import {
  type AccountRankingRow,
  type AccountSortKey,
  sortAccountRanking,
  toAccountRankingRows,
} from "@/features/telecom/lib/analysis-view-model";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type * as Types from "@/features/telecom/types";

export function useAnalysisAccountRanking(
  m: Types.ColumnMapping,
  group: { keys: Types.CanalKey[] } | null,
  subchannels: ChannelDef[] | undefined,
  top50View: "source" | "destination",
  fetchOperatorsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>,
  fetchDestinationsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>,
  topLimit: number,
) {
  const [top50Rows, setTop50Rows] = useState<AccountRankingRow[]>([]);
  const [top50Loading, setTop50Loading] = useState(false);
  const [sortBy, setSortBy] = useState<AccountSortKey>("total");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const onSort = (key: AccountSortKey) => {
    if (sortBy === key) setSortDir((current) => (current === "desc" ? "asc" : "desc"));
    else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  useEffect(() => {
    if (!group) return;
    let active = true;
    setTop50Loading(true);
    (top50View === "source"
      ? fetchOperatorsForGroup(m, group.keys, subchannels)
      : fetchDestinationsForGroup(m, group.keys, subchannels)
    )
      .then(toAccountRankingRows)
      .then((rows) => {
        if (active) setTop50Rows(rows);
      })
      .catch(() => {
        if (active) setTop50Rows([]);
      })
      .finally(() => {
        if (active) setTop50Loading(false);
      });
    return () => {
      active = false;
    };
  }, [top50View, group, subchannels, m, fetchOperatorsForGroup, fetchDestinationsForGroup]);

  const sortedTop50 = useMemo(
    () => sortAccountRanking(top50Rows, sortBy, sortDir, topLimit),
    [top50Rows, sortBy, sortDir, topLimit],
  );

  return { top50Rows, top50Loading, sortBy, sortDir, onSort, sortedTop50 };
}
