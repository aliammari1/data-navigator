"use client";

import { type RefObject, useCallback } from "react";
import {
  fetchCanalHourlyMatrix,
  fetchCustomerProfile,
  fetchDailyTrend,
  fetchDestinationsForGroup,
  fetchFiltered,
  fetchFilteredCount,
  fetchFilteredPage,
  fetchOperators,
  fetchOperatorsForGroup,
  fetchRegions,
  fetchRegionsForGroup,
  runCustomKPIExpr,
} from "../../domain/queries";
import type { ChannelDef } from "../../domain/report-engine";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type * as Types from "../../domain/types";

type RemoteOverview = {
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
} | null;

export function useTelecomReportFetchers(
  tableNameRef: RefObject<string>,
  remoteOverviewRef: RefObject<RemoteOverview>,
) {
  const fetchOperatorsBound = useCallback(
    (m: Types.ColumnMapping, sm = [] as Types.StatusMapping[]) => {
      const remote = remoteOverviewRef.current;
      if (remote) return Promise.resolve(remote.operators);
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current
        ? fetchOperators(tableNameRef.current, m, sm, range?.from ?? "", range?.to ?? "")
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchRegionsBound = useCallback(
    (m: Types.ColumnMapping, sm = [] as Types.StatusMapping[]) => {
      const remote = remoteOverviewRef.current;
      if (remote) return Promise.resolve(remote.regions);
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current
        ? fetchRegions(tableNameRef.current, m, sm, range?.from ?? "", range?.to ?? "")
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchOperatorsForGroupBound = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[], subchannels?: ChannelDef[]) => {
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchOperatorsForGroup(
            tableNameRef.current,
            m,
            groupKeys,
            undefined,
            subchannels,
            range?.from ?? "",
            range?.to ?? "",
          )
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchRegionsForGroupBound = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[]) => {
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchRegionsForGroup(
            tableNameRef.current,
            m,
            groupKeys,
            undefined,
            range?.from ?? "",
            range?.to ?? "",
          )
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchDestinationsForGroupBound = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[], subchannels?: ChannelDef[]) => {
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchDestinationsForGroup(
            tableNameRef.current,
            m,
            groupKeys,
            undefined,
            subchannels,
            range?.from ?? "",
            range?.to ?? "",
          )
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchCanalHourlyMatrixBound = useCallback(
    (m: Types.ColumnMapping) => {
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchCanalHourlyMatrix(tableNameRef.current, m, range?.from ?? "", range?.to ?? "")
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchDailyTrendBound = useCallback(
    (m: Types.ColumnMapping) => {
      const range = useTelecomTimeStore.getState().periodRange;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchDailyTrend(tableNameRef.current, m, range?.from ?? "", range?.to ?? "")
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchCustomerProfileBound = useCallback(
    (m: Types.ColumnMapping, msisdn: string) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? fetchCustomerProfile(tableNameRef.current, m, msisdn)
        : Promise.resolve(null),
    [remoteOverviewRef, tableNameRef],
  );

  const fetchFilteredBound = useCallback(
    (
      m: Types.ColumnMapping,
      f: Types.FilterState,
      sm: Types.StatusMapping[],
      limit: number,
      offset: number,
      sortCol: string,
      sortDir: Types.SortDir,
    ) => {
      const range = useTelecomTimeStore.getState().periodRange;
      const scoped: Types.FilterState =
        range && !f.dateFrom && !f.dateTo ? { ...f, dateFrom: range.from, dateTo: range.to } : f;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchFiltered(tableNameRef.current, m, scoped, sm, limit, offset, sortCol, sortDir)
        : Promise.resolve({ rows: [], total: 0 });
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchFilteredCountBound = useCallback(
    (m: Types.ColumnMapping, f: Types.FilterState, sm: Types.StatusMapping[]) => {
      const range = useTelecomTimeStore.getState().periodRange;
      const scoped: Types.FilterState =
        range && !f.dateFrom && !f.dateTo ? { ...f, dateFrom: range.from, dateTo: range.to } : f;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchFilteredCount(tableNameRef.current, m, scoped, sm)
        : Promise.resolve(0);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const fetchFilteredPageBound = useCallback(
    (
      m: Types.ColumnMapping,
      f: Types.FilterState,
      sm: Types.StatusMapping[],
      limit: number,
      offset: number,
      sortCol: string,
      sortDir: Types.SortDir,
    ) => {
      const range = useTelecomTimeStore.getState().periodRange;
      const scoped: Types.FilterState =
        range && !f.dateFrom && !f.dateTo ? { ...f, dateFrom: range.from, dateTo: range.to } : f;
      return tableNameRef.current && !remoteOverviewRef.current
        ? fetchFilteredPage(tableNameRef.current, m, scoped, sm, limit, offset, sortCol, sortDir)
        : Promise.resolve([]);
    },
    [remoteOverviewRef, tableNameRef],
  );

  const runCustomKPIExprBound = useCallback(
    (sqlExpr: string) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? runCustomKPIExpr(tableNameRef.current, sqlExpr)
        : Promise.resolve(0),
    [remoteOverviewRef, tableNameRef],
  );

  return {
    fetchOperators: fetchOperatorsBound,
    fetchRegions: fetchRegionsBound,
    fetchOperatorsForGroup: fetchOperatorsForGroupBound,
    fetchRegionsForGroup: fetchRegionsForGroupBound,
    fetchDestinationsForGroup: fetchDestinationsForGroupBound,
    fetchCanalHourlyMatrix: fetchCanalHourlyMatrixBound,
    fetchDailyTrend: fetchDailyTrendBound,
    fetchCustomerProfile: fetchCustomerProfileBound,
    fetchFiltered: fetchFilteredBound,
    fetchFilteredCount: fetchFilteredCountBound,
    fetchFilteredPage: fetchFilteredPageBound,
    runCustomKPIExpr: runCustomKPIExprBound,
  };
}
