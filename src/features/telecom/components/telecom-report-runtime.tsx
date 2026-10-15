"use client";

import { Database, HardDrive, Settings2, Signal, Upload } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { AnimatedGridPattern } from "@/components/ui/animated-grid-pattern";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActiveDataset, useDatasets, useSetActiveDataset } from "@/core/queries/datasets";
import { useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useDataStore } from "@/core/stores/data-store";
import { useCurrentPage } from "@/features/collaboration/hooks/use-current-page";
import { TimeTravelAppbarWidget } from "@/features/telecom/components/time-travel-appbar";
import { KPI_FIELDS } from "@/features/telecom/constants";
import { useSharedOverview } from "@/features/telecom/hooks/use-shared-overview";
import { useTelecomAnalytics } from "@/features/telecom/hooks/use-telecom-analytics";
import { useTelecomUI } from "@/features/telecom/hooks/use-telecom-ui";
import { migrateLegacyDexieAnalyticsSnapshots } from "@/features/telecom/lib/analytics-snapshot-legacy-migration";
import {
  type AnalyticsSnapshotHistoryMeta,
  getAnalyticsSnapshot,
  listAnalyticsSnapshotMeta,
  loadAnalyticsSnapshotFromSQLite,
  type SQLiteAnalyticsSnapshot,
  saveAnalyticsSnapshot,
  saveAnalyticsSnapshotToSQLite,
} from "@/features/telecom/lib/analytics-sqlite-snapshot";
import { reattachCanalIcons, stripCanalIconsForPersist } from "@/features/telecom/lib/canal-config";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import { publishTelecomReportContext } from "@/features/telecom/lib/moudir-report-context";
import {
  fetchCanalHourlyMatrix as _fetchCanalHourlyMatrix,
  fetchCustomerProfile as _fetchCustomerProfile,
  fetchDailyTrend as _fetchDailyTrend,
  fetchDestinationsForGroup as _fetchDestinationsForGroup,
  fetchFiltered as _fetchFiltered,
  fetchFilteredCount as _fetchFilteredCount,
  fetchFilteredPage as _fetchFilteredPage,
  fetchOperators as _fetchOperators,
  fetchOperatorsForGroup as _fetchOperatorsForGroup,
  fetchRegions as _fetchRegions,
  fetchRegionsForGroup as _fetchRegionsForGroup,
  fetchServiceCodeRows as _fetchServiceCodeRows,
  runCustomKPIExpr as _runCustomKPIExpr,
} from "@/features/telecom/lib/queries";
import {
  fetchReplayDates,
  fetchReplayDay,
  type ReplayDayData,
  selectReplaySlice,
} from "@/features/telecom/lib/replay-day";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { getDatasetReportDate, isTelecomDataset } from "@/features/telecom/lib/telecom-dataset";
import {
  deriveEffectiveTemporalData,
  useTelecomTimeStore,
} from "@/features/telecom/lib/telecom-time-store";
import { DEFAULT_MAPPING, inferColumnMapping, useTelecomStore } from "@/features/telecom/store";
import type * as Types from "@/features/telecom/types";
import { useDashboardAccess } from "@/platform/auth/dashboard-access";
import { listRegisteredDatasets } from "@/platform/duckdb/duckdb";
import { ExportPanel } from "./export-panel";
import { TelecomTabStrip } from "./telecom-tab-strip";
import { UnknownStatusDialog } from "./unknown-status-dialog";

const DEFAULT_OVERVIEW_EXPORT_SECTIONS: Types.OverviewExportSectionKey[] = [
  "assistant",
  "revenueGroups",
  "status",
  "hourly",
  "canalShare",
  "canalAmount",
  "successRate",
  "canalTable",
  "dailyTrend",
];

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface TelecomReportRuntimeValue {
  dashboardLoaded: boolean;
  sharedOverviewMode: boolean;
  dashboardFileName: string;
  dashboardReportDate: string;
  dashboardTableName: string;
  telecomRole: "admin" | "user";
  access: ReturnType<typeof useDashboardAccess>;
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
  replayLoading: boolean;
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
  fetchServiceCodeRows: (m: Types.ColumnMapping) => Promise<Types.ServiceCodeRow[]>;
  runCustomKPIExpr: (sqlExpr: string) => Promise<number>;
  refreshAnalyticsHistory: () => Promise<void>;
  loadAnalyticsFromHistory: (id: number) => Promise<void>;
  exportActiveDatabase: () => Promise<void>;
}

const TelecomReportRuntimeContext = createContext<TelecomReportRuntimeValue | null>(null);

export function useTelecomReportRuntime() {
  const value = useContext(TelecomReportRuntimeContext);

  if (!value) {
    throw new Error("useTelecomReportRuntime must be used inside TelecomReportRuntimeProvider");
  }

  return value;
}

function msAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "snapshot";
  if (mins < 60) return `snapshot · ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `snapshot · ${hrs}h`;
  return `snapshot · ${Math.floor(hrs / 24)}d`;
}

function getDatasetViewName(
  dataset:
    | {
        tableName?: string;
        viewName?: string;
      }
    | null
    | undefined,
): string {
  return dataset?.viewName || dataset?.tableName || "";
}

export function TelecomReportRuntimeProvider({
  children,
  /** Desktop-window mode: currently active tab segment (skips URL routing). */
  activeTab: activeTabProp,
  /** Desktop-window mode: called instead of router.push when switching tabs. */
  onTabChange,
  windowDatasetId,
}: {
  children: React.ReactNode;
  activeTab?: string;
  onTabChange?: (seg: string) => void;
  windowDatasetId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const access = useDashboardAccess();
  const activeSubRoute =
    pathname.replace(/^\/dashboard\/telecom-report\/?/, "").split("/")[0] || "overview";
  useCurrentPage(`telecom:${activeSubRoute}`);

  const firstLoad = useRef(true);
  const fileNameRef = useRef("");
  const tableNameRef = useRef("");
  const snapshotLoadedForRef = useRef("");
  const lastLoadedDatasetIdRef = useRef<string | null>(null);
  const lastAutoSavedRef = useRef<string | null>(null);

  const { data: datasets = [] } = useDatasets();
  const { data: activeDataset } = useActiveDataset();
  const [selectedWindowDatasetId, setSelectedWindowDatasetId] = useState(windowDatasetId);
  const activeDatasetId = windowDatasetId ? selectedWindowDatasetId : (activeDataset?.id ?? null);
  const setActiveDatasetMutation = useSetActiveDataset();

  const replaceDatasetsFromCatalog = useDataStore((state) => state.replaceDatasetsFromCatalog);

  const setTelecomSession = useTelecomSessionStore((state) => state.setSession);
  const setAppContext = useAppContextStore((state) => state.setContext);
  const addActivity = useActivityStore((state) => state.addEvent);

  const [analyticsHistory, setAnalyticsHistory] = useState<AnalyticsSnapshotHistoryMeta[]>([]);

  // Codes in the new file that aren't in the known taxonomy — shown in the
  // blocking dialog until the user explicitly assigns each one.
  const [pendingUnknown, setPendingUnknown] = useState<Types.StatusMapping[] | null>(null);

  const refreshAnalyticsHistory = useCallback(async () => {
    setAnalyticsHistory(await listAnalyticsSnapshotMeta());
  }, []);

  // One-time, idempotent: lift any snapshots left over in the legacy Dexie
  // store onto the durable SQLite history table, then refresh the list so
  // they show up immediately. No-ops instantly on every run after the first.
  useEffect(() => {
    let cancelled = false;
    void migrateLegacyDexieAnalyticsSnapshots().then(({ migrated }) => {
      if (!cancelled && migrated > 0) void refreshAnalyticsHistory();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshAnalyticsHistory]);

  useEffect(() => {
    let cancelled = false;

    async function syncDuckDBCatalog() {
      try {
        const catalog = await listRegisteredDatasets();

        if (!cancelled) {
          replaceDatasetsFromCatalog(catalog);
        }
      } catch {
        // DuckDB may not be ready during first render. The UI can still hydrate.
      }
    }

    syncDuckDBCatalog();

    return () => {
      cancelled = true;
    };
  }, [replaceDatasetsFromCatalog]);

  const telecomRole = access.role === "owner" ? "admin" : "user";

  const { installPrompt, setInstallPrompt, mapping, setMapping, statusMapping, setStatusMapping } =
    useTelecomUI({
      defaultMapping: DEFAULT_MAPPING,
      fileNameRef,
    });

  const telecomDatasets = useMemo(
    () =>
      datasets
        .filter(isTelecomDataset)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [datasets],
  );

  const activeTelecomDataset = useMemo(() => {
    const active = datasets.find((dataset) => dataset.id === activeDatasetId);

    if (active && isTelecomDataset(active)) return active;

    return telecomDatasets[0] ?? null;
  }, [datasets, activeDatasetId, telecomDatasets]);

  const dashboardTableName = getDatasetViewName(activeTelecomDataset);
  const dashboardLoaded = Boolean(activeTelecomDataset && dashboardTableName);
  // Falls back to the table name so this is never empty when dashboardLoaded is
  // true — activeTelecomDataset.name can be blank for datasets restored through
  // the legacy zustand-persist migration (data-store.ts's migrateDataset), which
  // backfills tableName/viewName independently of name.
  const dashboardFileName = activeTelecomDataset?.name || dashboardTableName || "";
  const dashboardReportDate = getDatasetReportDate(activeTelecomDataset);

  const remoteOverviewRef = useRef<ReturnType<typeof useSharedOverview>["remoteOverview"]>(null);

  useEffect(() => {
    tableNameRef.current = dashboardTableName;
  }, [dashboardTableName]);

  const getTableName = useCallback(() => tableNameRef.current, []);

  const fetchOperators = useCallback((m: Types.ColumnMapping, sm = []) => {
    const remote = remoteOverviewRef.current;
    if (remote) return Promise.resolve(remote.operators);
    return tableNameRef.current
      ? _fetchOperators(tableNameRef.current, m, sm as Types.StatusMapping[])
      : Promise.resolve([]);
  }, []);

  const fetchRegions = useCallback((m: Types.ColumnMapping, sm = []) => {
    const remote = remoteOverviewRef.current;
    if (remote) return Promise.resolve(remote.regions);
    return tableNameRef.current
      ? _fetchRegions(tableNameRef.current, m, sm as Types.StatusMapping[])
      : Promise.resolve([]);
  }, []);

  const fetchOperatorsForGroup = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[], subchannels?: ChannelDef[]) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchOperatorsForGroup(tableNameRef.current, m, groupKeys, undefined, subchannels)
        : Promise.resolve([]),
    [],
  );

  const fetchRegionsForGroup = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[]) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchRegionsForGroup(tableNameRef.current, m, groupKeys)
        : Promise.resolve([]),
    [],
  );

  const fetchDestinationsForGroup = useCallback(
    (m: Types.ColumnMapping, groupKeys: Types.CanalKey[], subchannels?: ChannelDef[]) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchDestinationsForGroup(tableNameRef.current, m, groupKeys, undefined, subchannels)
        : Promise.resolve([]),
    [],
  );

  const fetchCanalHourlyMatrix = useCallback(
    (m: Types.ColumnMapping) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchCanalHourlyMatrix(tableNameRef.current, m)
        : Promise.resolve([]),
    [],
  );

  const fetchDailyTrend = useCallback(
    (m: Types.ColumnMapping) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchDailyTrend(tableNameRef.current, m)
        : Promise.resolve([]),
    [],
  );

  const fetchCustomerProfile = useCallback(
    (m: Types.ColumnMapping, msisdn: string) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchCustomerProfile(tableNameRef.current, m, msisdn)
        : Promise.resolve(null),
    [],
  );

  const fetchFiltered = useCallback(
    (
      m: Types.ColumnMapping,
      f: Types.FilterState,
      sm: Types.StatusMapping[],
      limit: number,
      offset: number,
      sortCol: string,
      sortDir: Types.SortDir,
    ) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchFiltered(tableNameRef.current, m, f, sm, limit, offset, sortCol, sortDir)
        : Promise.resolve({ rows: [], total: 0 }),
    [],
  );

  const fetchFilteredCount = useCallback(
    (m: Types.ColumnMapping, f: Types.FilterState, sm: Types.StatusMapping[]) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchFilteredCount(tableNameRef.current, m, f, sm)
        : Promise.resolve(0),
    [],
  );

  const fetchFilteredPage = useCallback(
    (
      m: Types.ColumnMapping,
      f: Types.FilterState,
      sm: Types.StatusMapping[],
      limit: number,
      offset: number,
      sortCol: string,
      sortDir: Types.SortDir,
    ) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchFilteredPage(tableNameRef.current, m, f, sm, limit, offset, sortCol, sortDir)
        : Promise.resolve([]),
    [],
  );

  const fetchServiceCodeRows = useCallback(
    (m: Types.ColumnMapping) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _fetchServiceCodeRows(tableNameRef.current, m)
        : Promise.resolve([]),
    [],
  );

  const runCustomKPIExpr = useCallback(
    (sqlExpr: string) =>
      tableNameRef.current && !remoteOverviewRef.current
        ? _runCustomKPIExpr(tableNameRef.current, sqlExpr)
        : Promise.resolve(0),
    [],
  );

  const analytics = useTelecomAnalytics({
    getTableName,
    mapping,
    loaded: dashboardLoaded,
    statusMapping,
    firstLoad,
    fileNameRef,
    onStatusMappingAdditions: (additions) => {
      // Show the blocking dialog — do NOT merge into statusMapping yet.
      // The user must explicitly assign every code before we proceed.
      setPendingUnknown(additions);
    },
  });

  useEffect(() => {
    if (!activeTelecomDataset || !dashboardTableName) return;

    if (lastLoadedDatasetIdRef.current === activeTelecomDataset.id) return;
    lastLoadedDatasetIdRef.current = activeTelecomDataset.id;

    if (!windowDatasetId && activeDatasetId !== activeTelecomDataset.id) {
      setActiveDatasetMutation.mutate(activeTelecomDataset.id);
    }

    fileNameRef.current = activeTelecomDataset.name;
    firstLoad.current = true;

    const datasetCols = activeTelecomDataset.columns?.map((c) => c.name) ?? [];
    if (datasetCols.length > 0) {
      const autoMapping = inferColumnMapping(datasetCols);
      setMapping(autoMapping);
    }

    setTelecomSession({
      tableName: dashboardTableName,
      fileName: activeTelecomDataset.name,
      reportDate: getDatasetReportDate(activeTelecomDataset),
    });
  }, [
    activeDatasetId,
    windowDatasetId,
    activeTelecomDataset,
    dashboardTableName,
    setActiveDatasetMutation,
    setTelecomSession,
    setMapping,
  ]);

  const kpi = analytics.kpi;
  const canals = analytics.canals;
  const hourly = analytics.hourly;
  const statusData = analytics.statusData;
  const operators = analytics.operators;
  const regions = analytics.regions;
  const [replayDates, setReplayDates] = useState<string[]>([]);
  const replayDate = useTelecomTimeStore((state) => state.replayDate);
  const setReplayDate = useTelecomTimeStore((state) => state.setReplayDate);
  const [replayDay, setReplayDay] = useState<ReplayDayData | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);

  useEffect(() => {
    if (!dashboardLoaded || !dashboardTableName) {
      setReplayDates([]);
      setReplayDate(null, false);
      setReplayDay(null);
      setReplayError(null);
      return;
    }
    let cancelled = false;
    void fetchReplayDates(dashboardTableName, mapping)
      .then((dates) => {
        if (cancelled) return;
        setReplayDates(dates);
        setReplayError(null);
        const current = useTelecomTimeStore.getState().replayDate;
        if (current && !dates.includes(current)) {
          setReplayDate(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReplayDates([]);
          setReplayDate(null, false);
          setReplayError("Dates indisponibles pour ce jeu de données.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, dashboardTableName, mapping, setReplayDate]);

  useEffect(() => {
    if (!dashboardLoaded || !dashboardTableName || !replayDate) {
      setReplayDay(null);
      setReplayLoading(false);
      return;
    }
    let cancelled = false;
    setReplayLoading(true);
    setReplayError(null);
    setReplayDay(null);
    void fetchReplayDay(dashboardTableName, mapping, statusMapping, replayDate)
      .then((day) => {
        if (!cancelled) setReplayDay(day);
      })
      .catch(() => {
        if (!cancelled) {
          setReplayDay(null);
          setReplayError("Le rejeu du jour n'a pas pu être calculé.");
        }
      })
      .finally(() => {
        if (!cancelled) setReplayLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, dashboardTableName, mapping, statusMapping, replayDate]);

  const [persistingSnapshot, setPersistingSnapshot] = useState(false);
  const [snapshotedAt, setSnapshotedAt] = useState<number | null>(null);

  const handlePersistAnalytics = useCallback(async () => {
    if (!kpi || !dashboardFileName || !dashboardTableName) {
      toast.error("Impossible de sauvegarder : aucun jeu de données actif");
      return;
    }

    setPersistingSnapshot(true);

    try {
      await saveAnalyticsSnapshot({
        label: dashboardFileName,
        fileName: dashboardFileName,
        tableName: dashboardTableName,
        kpi,
        canals: stripCanalIconsForPersist(canals),
        hourly,
        statusData,
        operators,
        regions,
        rawStatuses: analytics.rawStatuses ?? [],
        leafStats: analytics.leafStats,
        totalTransactions: kpi.totalTransactions,
        successRate: kpi.successRate,
      });

      await refreshAnalyticsHistory();

      addActivity({
        type: "telecom_analysis_saved",
        message: `Saved telecom analytics for ${dashboardFileName}`,
        tableName: dashboardTableName,
        metadata: {
          totalTransactions: kpi.totalTransactions,
          successRate: kpi.successRate,
        },
      });

      toast("Analytics sauvegardés", {
        description: dashboardFileName,
      });
    } catch (err) {
      console.error("[telecom] handlePersistAnalytics failed:", err);
      const detail = err instanceof Error ? err.message : String(err);
      toast.error("Échec de la sauvegarde", { description: detail });
    } finally {
      setPersistingSnapshot(false);
    }
  }, [
    kpi,
    dashboardFileName,
    dashboardTableName,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    analytics.rawStatuses,
    analytics.leafStats,
    refreshAnalyticsHistory,
    addActivity,
  ]);

  const [selectedKpis, setSelectedKpis] = useState<Set<keyof Types.KPISummary>>(
    () => new Set(KPI_FIELDS.map((field) => field.key)),
  );

  const toggleKpi = useCallback((key: keyof Types.KPISummary) => {
    setSelectedKpis((prev) => {
      const next = new Set(prev);

      if (next.has(key)) next.delete(key);
      else next.add(key);

      return next;
    });
  }, []);

  const [selectedOverviewSections, setSelectedOverviewSections] = useState<
    Set<Types.OverviewExportSectionKey>
  >(() => new Set(DEFAULT_OVERVIEW_EXPORT_SECTIONS));

  const toggleOverviewSection = useCallback((key: Types.OverviewExportSectionKey) => {
    setSelectedOverviewSections((prev) => {
      const next = new Set(prev);

      if (next.has(key)) next.delete(key);
      else next.add(key);

      return next;
    });
  }, []);

  useEffect(() => {
    fileNameRef.current = dashboardFileName;
  }, [dashboardFileName]);

  useEffect(() => {
    setTelecomSession({
      tableName: dashboardTableName,
      fileName: dashboardFileName,
      reportDate: dashboardReportDate,
    });

    useTelecomStore.getState().setFileName(dashboardFileName);
    useTelecomStore.getState().setReportDate(dashboardReportDate);

    setAppContext({
      activeDomain: "telecom",
      activeDatasetId: activeTelecomDataset?.id ?? activeDatasetId ?? null,
      activeTableName: dashboardTableName || null,
    });
  }, [
    dashboardTableName,
    dashboardFileName,
    dashboardReportDate,
    activeDatasetId,
    activeTelecomDataset?.id,
    setAppContext,
    setTelecomSession,
  ]);

  const { rawStatuses, isFetching: analyticsIsFetching } = analytics;

  const { remoteOverview } = useSharedOverview({
    enabled: Boolean(dashboardLoaded && kpi),
    fileName: dashboardFileName,
    reportDate: dashboardReportDate,
    kpi,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses,
    leafStats: analytics.leafStats,
  });
  remoteOverviewRef.current = remoteOverview;

  // Reset snapshot tracking whenever the active table changes (dataset switch).
  // biome-ignore lint/correctness/useExhaustiveDependencies: dashboardTableName is only a re-run trigger, not read in the body
  useEffect(() => {
    snapshotLoadedForRef.current = "";
    setSnapshotedAt(null);
  }, [dashboardTableName]);

  // Auto-load: when analytics settle with no data (DuckDB table absent), restore
  // the last SQLite snapshot for this dataset so the UI shows something immediately.
  // biome-ignore lint/correctness/useExhaustiveDependencies: analytics setters are stable useCallback refs
  useEffect(() => {
    if (!dashboardLoaded || analyticsIsFetching || kpi !== null || !dashboardTableName) return;
    if (snapshotLoadedForRef.current === dashboardTableName) return;
    snapshotLoadedForRef.current = dashboardTableName;

    let cancelled = false;
    void loadAnalyticsSnapshotFromSQLite(dashboardTableName).then((snapshot) => {
      if (cancelled || !snapshot?.kpi) return;
      analytics.setKpi(snapshot.kpi as Types.KPISummary);
      analytics.setCanals(reattachCanalIcons(snapshot.canals));
      analytics.setHourly(snapshot.hourly as Types.HourlyRow[]);
      analytics.setStatusData(snapshot.statusData as Types.StatusRow[]);
      analytics.setOperators(snapshot.operators as Types.OperatorRow[]);
      analytics.setRegions(snapshot.regions as Types.RegionRow[]);
      analytics.setRawStatuses((snapshot.rawStatuses ?? []) as Types.RawStatusRow[]);
      if (snapshot.leafStats) {
        analytics.setLeafStats(snapshot.leafStats);
      }
      setSnapshotedAt(snapshot.computedAt);
    });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, analyticsIsFetching, kpi, dashboardTableName]);

  // Auto-save: when fresh analytics complete, snapshot them to SQLite and clear
  // the snapshot indicator (we are now showing live data, not a stored snapshot).
  useEffect(() => {
    if (!kpi || !dashboardTableName || analyticsIsFetching) return;
    const payload: SQLiteAnalyticsSnapshot = {
      tableName: dashboardTableName,
      fileName: dashboardFileName,
      kpi,
      canals: stripCanalIconsForPersist(canals),
      hourly,
      statusData,
      operators,
      regions,
      rawStatuses: rawStatuses ?? [],
      leafStats: analytics.leafStats,
      computedAt: Date.now(),
    };
    const saveKey = JSON.stringify({ ...payload, computedAt: 0 });
    if (lastAutoSavedRef.current === saveKey) return;
    lastAutoSavedRef.current = saveKey;
    setSnapshotedAt(null);
    publishTelecomReportContext(payload);
    void saveAnalyticsSnapshotToSQLite(payload).catch((err) => {
      console.error("[telecom] auto-save snapshot failed:", err);
    });
  }, [
    kpi,
    dashboardTableName,
    analyticsIsFetching,
    dashboardFileName,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses,
    analytics.leafStats,
  ]);

  const sharedOverviewMode = !dashboardLoaded && Boolean(remoteOverview);
  const restoredSnapshotMode = Boolean(kpi) && !dashboardLoaded;
  // In desktop-window mode use the local activeTab state; otherwise derive from URL.
  const historyRoute = activeTabProp
    ? activeTabProp === "history"
    : pathname.endsWith("/telecom-report/history");

  // The bare hub route (`/dashboard/telecom-report/page.tsx`) has exactly one
  // job — an unconditional `redirect()` to the Vue d'ensemble tab — and never
  // renders any data-dependent UI itself. It must always get a chance to run
  // regardless of whether a dataset is loaded; otherwise (see below) `children`
  // never mounts on a dataset-less profile and the hub silently never redirects.
  const isHubRoute = !activeTabProp && pathname === "/dashboard/telecom-report";

  const reportContentVisible =
    dashboardLoaded || sharedOverviewMode || restoredSnapshotMode || historyRoute || isHubRoute;

  const effectiveFileName = sharedOverviewMode
    ? remoteOverview?.fileName || dashboardFileName
    : dashboardFileName;
  const effectiveReportDate = sharedOverviewMode
    ? remoteOverview?.reportDate || dashboardReportDate
    : dashboardReportDate;
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const rawKpi = sharedOverviewMode ? (remoteOverview?.kpi ?? null) : kpi;
  const rawCanals = sharedOverviewMode ? (remoteOverview?.canals ?? []) : canals;
  const rawStatusData = sharedOverviewMode ? (remoteOverview?.statusData ?? []) : statusData;

  const replaySlice = useMemo(
    () =>
      !sharedOverviewMode &&
      replayDay?.date === replayDate &&
      replayDay?.tableName === dashboardTableName &&
      rawKpi
        ? selectReplaySlice(replayDay, selectedHour, rawKpi, rawCanals)
        : null,
    [
      sharedOverviewMode,
      replayDay,
      replayDate,
      dashboardTableName,
      selectedHour,
      rawKpi,
      rawCanals,
    ],
  );
  const fallbackSlice = useMemo(
    () =>
      deriveEffectiveTemporalData({
        kpi: rawKpi,
        canals: rawCanals,
        statusData: rawStatusData,
        hourly: sharedOverviewMode ? (remoteOverview?.hourly ?? []) : hourly,
        selectedHour,
      }),
    [
      rawKpi,
      rawCanals,
      rawStatusData,
      hourly,
      selectedHour,
      sharedOverviewMode,
      remoteOverview?.hourly,
    ],
  );
  const effectiveKpi = replaySlice?.kpi ?? fallbackSlice.effectiveKpi;
  const effectiveCanals = replaySlice?.canals ?? fallbackSlice.effectiveCanals;
  const effectiveStatusData = replaySlice?.statusData ?? fallbackSlice.effectiveStatusData;
  const effectiveHourly =
    replaySlice?.hourly ?? (sharedOverviewMode ? (remoteOverview?.hourly ?? []) : hourly);
  const effectiveOperators = sharedOverviewMode ? (remoteOverview?.operators ?? []) : operators;
  const effectiveRegions = sharedOverviewMode ? (remoteOverview?.regions ?? []) : regions;
  const effectiveRawStatuses = sharedOverviewMode
    ? (remoteOverview?.rawStatuses ?? [])
    : rawStatuses;

  const replayPending = Boolean(
    (replayDate && !replaySlice && !sharedOverviewMode) ||
      (selectedHour !== null && !replaySlice && !sharedOverviewMode),
  );
  const overviewKpi = replayPending ? null : effectiveKpi;
  const overviewCanals = replayPending ? [] : effectiveCanals;
  const overviewHourly = replayPending ? [] : effectiveHourly;
  const overviewStatusData = replayPending ? [] : effectiveStatusData;
  const overviewLeafStats = replayPending
    ? undefined
    : sharedOverviewMode
      ? remoteOverview?.leafStats
      : selectedHour !== null
        ? undefined
        : analytics.leafStats;

  async function loadAnalyticsFromHistory(id: number) {
    const cached = await getAnalyticsSnapshot(id);

    if (!cached) return;

    analytics.setKpi(cached.kpi);
    analytics.setCanals(reattachCanalIcons(cached.canals));
    analytics.setHourly(cached.hourly);
    analytics.setStatusData(cached.statusData);
    analytics.setOperators(cached.operators);
    analytics.setRegions(cached.regions);
    analytics.setRawStatuses(cached.rawStatuses);
    if (cached.leafStats) {
      analytics.setLeafStats(cached.leafStats);
    }

    addActivity({
      type: "dataset_selected",
      message: `Loaded saved telecom analytics for ${cached.fileName}`,
      tableName: cached.tableName,
    });

    if (onTabChange) onTabChange("overview");
    else router.push("/dashboard/telecom-report/overview");
  }

  async function exportActiveDatabase() {
    if (!access.permissions.canExport) return;

    if (!activeTelecomDataset?.id) {
      toast.error("Aucun dataset actif à exporter");
      return;
    }

    const { exportDatasetSnapshotFile } = await import("@/platform/duckdb/duckdb-fs");

    await exportDatasetSnapshotFile({
      datasetId: activeTelecomDataset.id,
      defaultPath: `${dashboardFileName || activeTelecomDataset.name || activeTelecomDataset.id}.parquet`,
    });
  }

  function goToTelecomUpload() {
    addActivity({
      type: "telecom_opened",
      message: "Opened telecom upload flow",
      tableName: dashboardTableName,
    });

    router.push("/dashboard/upload");
  }

  const runtimeValue: TelecomReportRuntimeValue = {
    dashboardLoaded: dashboardLoaded || sharedOverviewMode,
    sharedOverviewMode,
    dashboardFileName: effectiveFileName,
    dashboardReportDate: effectiveReportDate,
    dashboardTableName,
    telecomRole,
    access,
    mapping,
    setMapping,
    statusMapping,
    setStatusMapping,
    kpi: effectiveKpi,
    canals: effectiveCanals,
    hourly: effectiveHourly,
    statusData: effectiveStatusData,
    operators: effectiveOperators,
    regions: effectiveRegions,
    rawStatuses: effectiveRawStatuses,
    overviewKpi,
    overviewCanals,
    overviewHourly,
    overviewStatusData,
    overviewLeafStats,
    replayDate: sharedOverviewMode ? null : replayDate,
    replayDates: sharedOverviewMode ? [] : replayDates,
    replayLoading,
    replayError,
    setReplayDate,
    analyticsHistory,
    snapshotedAt,
    selectedKpis,
    toggleKpi,
    selectedOverviewSections,
    toggleOverviewSection,
    getTableName,
    fetchOperators,
    fetchRegions,
    fetchOperatorsForGroup,
    fetchRegionsForGroup,
    fetchDestinationsForGroup,
    fetchCanalHourlyMatrix,
    fetchDailyTrend,
    fetchFiltered,
    fetchFilteredCount,
    fetchFilteredPage,
    fetchCustomerProfile,
    fetchServiceCodeRows,
    runCustomKPIExpr,
    refreshAnalyticsHistory,
    loadAnalyticsFromHistory,
    exportActiveDatabase,
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <AnimatedGridPattern
        numSquares={28}
        maxOpacity={0.2}
        duration={5}
        repeatDelay={1}
        className="mask-[radial-gradient(900px_circle_at_center,white,transparent)] opacity-35"
      />

      <div className="sticky top-0 z-10 flex-none border-b border-border bg-background/95 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary/80">
              <Signal className="h-5 w-5 text-primary-foreground" />
            </div>

            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                Rapport des transactions télécom
              </div>

              <div className="mt-1">
                <TelecomDatasetPicker
                  datasets={telecomDatasets}
                  activeDatasetId={activeTelecomDataset?.id ?? null}
                  onUpload={goToTelecomUpload}
                  onSelect={(id) => {
                    if (windowDatasetId) setSelectedWindowDatasetId(id);
                    else setActiveDatasetMutation.mutate(id);

                    const selected = telecomDatasets.find((dataset) => dataset.id === id);

                    if (!selected) return;

                    const selectedViewName = getDatasetViewName(selected);

                    if (!selectedViewName) return;

                    fileNameRef.current = selected.name;
                    firstLoad.current = true;

                    setTelecomSession({
                      tableName: selectedViewName,
                      fileName: selected.name,
                      reportDate: getDatasetReportDate(selected),
                    });
                  }}
                />
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                {effectiveFileName && (
                  <span className="max-w-48 truncate font-mono text-muted-foreground">
                    {effectiveFileName}
                  </span>
                )}

                {effectiveReportDate && (
                  <>
                    <span>·</span>
                    <span>{effectiveReportDate}</span>
                  </>
                )}

                {effectiveKpi && (
                  <>
                    <span>·</span>
                    <span className="font-semibold text-primary">
                      {fmtN(effectiveKpi.totalTransactions)} transactions
                    </span>
                  </>
                )}

                {effectiveKpi && (
                  <>
                    <span>·</span>
                    <span
                      className={
                        effectiveKpi.successRate >= 90
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {fmtPct(effectiveKpi.successRate)} réussite
                    </span>
                  </>
                )}

                {snapshotedAt && (
                  <>
                    <span>·</span>
                    <span
                      title={`Analyse enregistrée le ${new Date(snapshotedAt).toLocaleString()}`}
                      className="flex items-center gap-0.5 text-amber-500 dark:text-amber-400"
                    >
                      <HardDrive className="h-3 w-3" />
                      {msAgo(snapshotedAt)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {(dashboardLoaded || sharedOverviewMode) && (
              <TimeTravelAppbarWidget
                hourly={overviewHourly}
                totalTransactions={overviewHourly.reduce((total, row) => total + row.total, 0)}
                replayDate={sharedOverviewMode ? null : replayDate}
                replayDates={sharedOverviewMode ? [] : replayDates}
                replayLoading={replayLoading || replayPending}
                replayError={replayError}
                onReplayDateChange={sharedOverviewMode ? undefined : setReplayDate}
              />
            )}

            {dashboardLoaded && kpi && (
              <button
                type="button"
                onClick={handlePersistAnalytics}
                disabled={persistingSnapshot}
                className="flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/15 disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" />
                {persistingSnapshot ? "Enregistrement…" : "Enregistrer l'analyse"}
              </button>
            )}

            {installPrompt && (
              <button
                type="button"
                onClick={() => {
                  (installPrompt as BeforeInstallPromptEvent).prompt?.();
                  setInstallPrompt(null);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
              >
                <HardDrive className="h-3.5 w-3.5" />
                Installer l'application
              </button>
            )}

            <button
              type="button"
              onClick={goToTelecomUpload}
              disabled={!access.permissions.canUpload}
              className="flex items-center gap-1.5 rounded-xl border-transparent bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Importer des données
            </button>

            {dashboardLoaded && (
              <>
                <ExportPanel
                  kpi={kpi}
                  canals={canals}
                  reportDate={dashboardReportDate}
                  fileName={dashboardFileName}
                  hourly={hourly}
                  operators={operators}
                  regions={regions}
                  statusData={statusData}
                  selectedKpis={selectedKpis}
                  selectedOverviewSections={selectedOverviewSections}
                  fetchDailyTrend={() => fetchDailyTrend(mapping)}
                />
              </>
            )}
          </div>
        </div>

        {onTabChange && (
          <div className="mt-3 border-b border-border">
            <TelecomTabStrip activeTab={activeTabProp} onTabChange={onTabChange} />
          </div>
        )}
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        {!reportContentVisible && (
          <div className="space-y-5">
            <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center sm:py-14">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Upload className="h-5 w-5" />
              </div>

              <h2 className="text-lg font-semibold text-foreground">
                Commencez avec un fichier de transactions
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Importez un fichier pour consulter les indicateurs, explorer les canaux et analyser
                les transactions. Le rapport s'ouvrira ici après l'import.
              </p>

              <button
                type="button"
                onClick={goToTelecomUpload}
                disabled={!access.permissions.canUpload}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                Importer un fichier
              </button>
              {!access.permissions.canUpload && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Demandez l'accès à l'import pour ajouter un rapport.
                </p>
              )}
            </div>
          </div>
        )}

        {reportContentVisible && (
          <TelecomReportRuntimeContext.Provider value={runtimeValue}>
            {sharedOverviewMode && remoteOverview && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-primary/20 bg-primary/5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="size-2 rounded-full bg-primary flex-none" />
                  <span className="font-semibold text-foreground truncate">
                    Présentation partagée par {remoteOverview.presenterName}
                  </span>
                  <span className="text-muted-foreground hidden sm:inline truncate">
                    · {remoteOverview.fileName} ({remoteOverview.reportDate})
                  </span>
                </div>
                <div className="text-[11px] tabular-nums text-muted-foreground flex-none">
                  Mis à jour à {new Date(remoteOverview.updatedAt).toLocaleTimeString()}
                </div>
              </div>
            )}

            <div className="flex min-h-0 gap-4">
              <section
                id="telecom-report-panel"
                aria-label="Contenu du rapport télécom"
                className="min-w-0 flex-1"
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {children}
                  </motion.div>
                </AnimatePresence>
              </section>
            </div>
          </TelecomReportRuntimeContext.Provider>
        )}
      </div>

      {/* ── Unknown-status gate — blocks interaction until all codes are assigned ── */}
      {pendingUnknown && pendingUnknown.length > 0 && (
        <UnknownStatusDialog
          pending={pendingUnknown}
          rawStatuses={rawStatuses ?? []}
          onConfirm={(confirmed) => {
            setStatusMapping((prev) => [...prev, ...confirmed]);
            setPendingUnknown(null);
          }}
        />
      )}
    </div>
  );
}

export function TelecomLoadingPanel({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20">
      <div className="relative h-12 w-12">
        <div className="absolute inset-0 animate-spin rounded-full border-t-2 border-primary" />
      </div>

      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function TelecomDatasetPicker({
  datasets,
  activeDatasetId,
  onSelect,
  onUpload,
}: {
  datasets: Array<{
    id: string;
    name: string;
    tableName: string;
    viewName?: string;
    rowCount: number;
  }>;
  activeDatasetId: string | null;
  onSelect: (id: string) => void;
  onUpload: () => void;
}) {
  if (datasets.length === 0) {
    return (
      <Button
        type="button"
        size="sm"
        onClick={onUpload}
        className="gap-2 rounded-xl text-xs font-bold shadow-sm"
      >
        <Upload className="h-4 w-4" />
        Charger un rapport
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Database className="h-4 w-4 text-muted-foreground shrink-0" />

      <Select value={activeDatasetId ?? undefined} onValueChange={(val) => onSelect(val)}>
        <SelectTrigger className="h-9 max-w-72 rounded-xl border-border bg-background text-xs shadow-xs">
          <SelectValue placeholder="Choisir un rapport" />
        </SelectTrigger>
        <SelectContent>
          {datasets.map((dataset) => (
            <SelectItem key={dataset.id} value={dataset.id} className="text-xs">
              {dataset.name} · {dataset.rowCount.toLocaleString("fr-FR")} lignes
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
