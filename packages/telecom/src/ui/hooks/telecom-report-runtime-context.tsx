"use client";

import { createContext, useContext } from "react";
import type { AnalyticsSnapshotHistoryMeta } from "../../domain/analytics-sqlite-snapshot";
import type { TelecomPeriodRange } from "../../domain/period-utils";
import type { ChannelDef } from "../../domain/report-engine";
import type * as Types from "../../domain/types";
import type { TelecomAccess } from "../host-ui-ports";

export interface TelecomReportRuntimeValue {
  dashboardLoaded: boolean;
  sharedOverviewMode: boolean;
  dashboardFileName: string;
  dashboardReportDate: string;
  dashboardTableName: string;
  telecomRole: "admin" | "user";
  access: TelecomAccess;
  mapping: Types.ColumnMapping;
  setMapping: React.Dispatch<React.SetStateAction<Types.ColumnMapping>>;
  statusMapping: Types.StatusMapping[];
  setStatusMapping: React.Dispatch<React.SetStateAction<Types.StatusMapping[]>>;
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  rawStatuses: Types.RawStatusRow[];
  overviewKpi: Types.KPISummary | null;
  overviewCanals: Types.CanalSummary[];
  overviewHourly: Types.HourlyRow[];
  overviewStatusData: Types.StatusRow[];
  overviewLeafStats?: Record<string, Types.DeepHierarchyLeafStats>;
  replayDate: string | null;
  replayDates: string[];
  /** Unified global period range (`null` = full dataset). */
  periodRange: TelecomPeriodRange | null;
  /** Convenience ISO start date (`""` when full dataset). */
  dateFrom: string;
  /** Convenience ISO end date (`""` when full dataset). */
  dateTo: string;
  comparePrevious: boolean;
  comparisonRange: TelecomPeriodRange | null;
  setPeriodRange: (range: TelecomPeriodRange | null) => void;
  resetPeriod: () => void;
  replayLoading: boolean;
  overviewAnalyticsLoading: boolean;
  replayError: string | null;
  setReplayDate: (date: string) => void;
  analyticsHistory: AnalyticsSnapshotHistoryMeta[];
  snapshotedAt: number | null;
  selectedKpis: Set<keyof Types.KPISummary>;
  toggleKpi: (key: keyof Types.KPISummary) => void;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  getTableName: () => string;
  fetchOperators: (m: Types.ColumnMapping) => Promise<Types.OperatorRow[]>;
  fetchRegions: (m: Types.ColumnMapping) => Promise<Types.RegionRow[]>;
  fetchOperatorsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>;
  fetchRegionsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
  ) => Promise<Types.RegionRow[]>;
  fetchDestinationsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>;
  fetchCanalHourlyMatrix: (m: Types.ColumnMapping) => Promise<Types.CanalHourCell[]>;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  fetchFiltered: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
    limit: number,
    offset: number,
    sortCol: string,
    sortDir: Types.SortDir,
  ) => Promise<{ rows: Types.RawRow[]; total: number }>;
  fetchFilteredCount: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
  ) => Promise<number>;
  fetchFilteredPage: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
    limit: number,
    offset: number,
    sortCol: string,
    sortDir: Types.SortDir,
  ) => Promise<Types.RawRow[]>;
  fetchCustomerProfile: (
    m: Types.ColumnMapping,
    msisdn: string,
  ) => Promise<Types.CustomerProfileData | null>;
  runCustomKPIExpr: (sqlExpr: string) => Promise<number>;
  refreshAnalyticsHistory: () => Promise<void>;
  loadAnalyticsFromHistory: (id: number) => Promise<void>;
  exportActiveDatabase: () => Promise<void>;
}

export const TelecomReportRuntimeContext = createContext<TelecomReportRuntimeValue | null>(null);

export function useTelecomReportRuntime() {
  const value = useContext(TelecomReportRuntimeContext);
  if (!value) {
    throw new Error("useTelecomReportRuntime must be used inside TelecomReportRuntimeProvider");
  }
  return value;
}

/** Non-throwing accessor for optional loading gates in tab shells. */
export function useOptionalTelecomReportRuntime() {
  return useContext(TelecomReportRuntimeContext);
}
