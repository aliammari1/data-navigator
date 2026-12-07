"use client";

import { ScreenLoading } from "@dn/desktop/ui";
import { AnimatedGridPattern } from "@dn/ui/animated-grid-pattern";
import { Button } from "@dn/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@dn/ui/select";
import { cn } from "@dn/ui/utils";
import { CalendarDays, Database, HardDrive, Signal, Table2, Upload, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import { fmtN, fmtPct } from "../../domain/format";
import { fetchPeriodKPI, type PeriodKPI } from "../../domain/period-queries";
import { previousPeriod } from "../../domain/period-view-model";
import { DEFAULT_MAPPING } from "../../domain/session-store";
import { addStatusMappingsToSpec } from "../../domain/spec-status-buckets";
import { getDatasetReportDate } from "../../domain/telecom-dataset";
import {
  kpiHeaderSuccessRateClass,
  mergeStatusMappings,
  sumHourlyTransactions,
} from "../../domain/telecom-presentation";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type * as Types from "../../domain/types";
import {
  TelecomReportRuntimeContext,
  type TelecomReportRuntimeValue,
} from "../hooks/telecom-report-runtime-context";
import { useSharedOverview } from "../hooks/use-shared-overview";
import { useTelecomActiveDataset } from "../hooks/use-telecom-active-dataset";
import { useTelecomAnalytics } from "../hooks/use-telecom-analytics";
import { useTelecomAnalyticsHistory } from "../hooks/use-telecom-analytics-history";
import { useTelecomEffectiveReportData } from "../hooks/use-telecom-effective-report-data";
import { useTelecomPersistAnalytics } from "../hooks/use-telecom-persist-analytics";
import { useTelecomReplayDay } from "../hooks/use-telecom-replay-day";
import {
  useTelecomActiveDatasetSession,
  useTelecomReportLegacyMigration,
  useTelecomTableNameRef,
} from "../hooks/use-telecom-report-bootstrap";
import { useTelecomReportExportSelection } from "../hooks/use-telecom-report-export-selection";
import { useTelecomReportFetchers } from "../hooks/use-telecom-report-fetchers";
import { useTelecomReportHistoryActions } from "../hooks/use-telecom-report-history-actions";
import { useTelecomReportSnapshots } from "../hooks/use-telecom-report-snapshots";
import { useTelecomSelectedHour } from "../hooks/use-telecom-time-ui";
import { useTelecomUI } from "../hooks/use-telecom-ui";
import { telecomRuntimeHost } from "../host-runtime-ports";
import { telecomCollabHost } from "../host-shell-ports";
import { ExportPanel } from "./export-panel";
import { TelecomPeriodBar } from "./telecom-period-bar";
import { TelecomTabStrip } from "./telecom-tab-strip";
import { TimeTravelAppbarWidget } from "./time-travel-appbar";
import { UnknownStatusDialog } from "./unknown-status-dialog";

export { useTelecomReportRuntime } from "../hooks/telecom-report-runtime-context";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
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
  const host = telecomRuntimeHost.get();
  const { pathname, push } = host.useNavigation();
  const access = host.useAccess();
  const activeSubRoute =
    pathname.replace(/^\/dashboard\/telecom-report\/?/, "").split("/")[0] || "overview";
  telecomCollabHost.get().useCurrentPage(`telecom:${activeSubRoute}`);

  const firstLoad = useRef(true);
  const fileNameRef = useRef("");
  const tableNameRef = useRef("");
  const lastLoadedDatasetIdRef = useRef<string | null>(null);

  const datasets = host.useDatasets();
  const hostActiveDatasetId = host.useActiveDatasetId();
  const [selectedWindowDatasetId, setSelectedWindowDatasetId] = useState(windowDatasetId);
  const activeDatasetId = windowDatasetId ? selectedWindowDatasetId : hostActiveDatasetId;
  const setActiveDataset = host.useSetActiveDataset();

  const { setSession: setTelecomSession } = host.useSyncSession();

  const { analyticsHistory, refreshAnalyticsHistory } = useTelecomAnalyticsHistory();

  // Codes in the new file that aren't in the known taxonomy — shown in the
  // blocking dialog until the user explicitly assigns each one.
  const [pendingUnknown, setPendingUnknown] = useState<Types.StatusMapping[] | null>(null);

  useTelecomReportLegacyMigration(refreshAnalyticsHistory);
  const telecomRole = access.role === "owner" ? "admin" : "user";

  const { installPrompt, setInstallPrompt, mapping, setMapping, statusMapping, setStatusMapping } =
    useTelecomUI({
      defaultMapping: DEFAULT_MAPPING,
      fileNameRef,
    });

  // Confirmed categories belong to the spec; "Autre" codes, or every code when the
  // spec file can't be written (web build), stay in the session.
  const saveConfirmedStatuses = async (confirmed: Types.StatusMapping[]) => {
    const specStore = useTelecomSpecStore.getState();
    const { spec, outside } = addStatusMappingsToSpec(specStore.spec, confirmed);
    const saved = spec !== specStore.spec && (await specStore.saveSpec(spec));
    const sessionOnly = saved ? outside : confirmed;
    if (sessionOnly.length > 0) {
      setStatusMapping((prev) => [...prev, ...sessionOnly]);
    }
    if (saved) {
      toast.success("Codes statut ajoutés à la spécification.");
    }
  };

  const {
    telecomDatasets,
    activeTelecomDataset,
    dashboardTableName,
    dashboardLoaded,
    dashboardFileName,
    dashboardReportDate,
  } = useTelecomActiveDataset(datasets, activeDatasetId ?? null);

  const remoteOverviewRef = useRef<ReturnType<typeof useSharedOverview>["remoteOverview"]>(null);

  useTelecomTableNameRef(tableNameRef, dashboardTableName);

  const getTableName = () => tableNameRef.current;

  const {
    fetchOperators,
    fetchRegions,
    fetchOperatorsForGroup,
    fetchRegionsForGroup,
    fetchDestinationsForGroup,
    fetchCanalHourlyMatrix,
    fetchDailyTrend,
    fetchCustomerProfile,
    fetchFiltered,
    fetchFilteredCount,
    fetchFilteredPage,
    runCustomKPIExpr,
  } = useTelecomReportFetchers(tableNameRef, remoteOverviewRef);

  const periodRange = useTelecomTimeStore((s) => s.periodRange);
  const comparePrevious = useTelecomTimeStore((s) => s.comparePrevious);
  const setPeriodRange = useTelecomTimeStore((s) => s.setPeriodRange);
  const resetPeriod = useTelecomTimeStore((s) => s.resetPeriod);

  const analytics = useTelecomAnalytics({
    getTableName,
    mapping,
    loaded: dashboardLoaded,
    statusMapping,
    periodRange,
    firstLoad,
    fileNameRef,
    onStatusMappingAutoMerge: (confident) => {
      setStatusMapping((prev) => mergeStatusMappings(prev, confident));
    },
    onStatusMappingAdditions: (ambiguous) => {
      if (ambiguous.length > 0) setPendingUnknown(ambiguous);
    },
  });

  useTelecomActiveDatasetSession({
    activeTelecomDataset,
    dashboardTableName,
    dashboardFileName,
    dashboardReportDate,
    activeDatasetId: activeDatasetId ?? null,
    windowDatasetId,
    fileNameRef,
    firstLoad,
    lastLoadedDatasetIdRef,
    setMapping,
  });

  const kpi = analytics.kpi;
  const canals = analytics.canals;
  const hourly = analytics.hourly;
  const statusData = analytics.statusData;
  const operators = analytics.operators;
  const regions = analytics.regions;
  const { replayDates, replayDate, setReplayDate, replayDay, replayLoading, replayError } =
    useTelecomReplayDay(dashboardLoaded, dashboardTableName, mapping, statusMapping);

  const { persistingSnapshot, handlePersistAnalytics } = useTelecomPersistAnalytics({
    kpi,
    dashboardFileName,
    dashboardTableName,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses: analytics.rawStatuses,
    leafStats: analytics.leafStats,
    refreshAnalyticsHistory,
  });

  const { selectedKpis, toggleKpi, selectedOverviewSections, toggleOverviewSection } =
    useTelecomReportExportSelection();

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

  const { snapshotedAt } = useTelecomReportSnapshots({
    dashboardLoaded,
    dashboardTableName,
    dashboardFileName,
    analyticsIsFetching,
    kpi,
    canals,
    hourly,
    statusData,
    operators,
    regions,
    rawStatuses,
    analytics,
  });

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
  const selectedHour = useTelecomSelectedHour();
  const rawKpi = sharedOverviewMode ? (remoteOverview?.kpi ?? null) : kpi;
  const rawCanals = sharedOverviewMode ? (remoteOverview?.canals ?? []) : canals;
  const rawStatusData = sharedOverviewMode ? (remoteOverview?.statusData ?? []) : statusData;

  const {
    effectiveKpi,
    effectiveCanals,
    effectiveStatusData,
    effectiveHourly,
    effectiveOperators,
    effectiveRegions,
    effectiveRawStatuses,
    replayPending,
  } = useTelecomEffectiveReportData({
    sharedOverviewMode,
    replayDay,
    replayDate,
    dashboardTableName,
    selectedHour,
    rawKpi,
    rawCanals,
    rawStatusData,
    hourly,
    operators,
    regions,
    rawStatuses,
    remoteHourly: remoteOverview?.hourly,
    remoteOperators: remoteOverview?.operators,
    remoteRegions: remoteOverview?.regions,
    remoteRawStatuses: remoteOverview?.rawStatuses,
  });
  const overviewKpi = replayPending ? null : effectiveKpi;
  const overviewCanals = replayPending ? [] : effectiveCanals;
  const overviewHourly = replayPending ? [] : effectiveHourly;
  const overviewStatusData = replayPending ? [] : effectiveStatusData;
  const overviewLeafStats = replayPending
    ? undefined
    : sharedOverviewMode
      ? remoteOverview?.leafStats
      : analytics.leafStats;

  const { loadAnalyticsFromHistory, exportActiveDatabase } = useTelecomReportHistoryActions({
    analytics,
    dashboardTableName,
    dashboardFileName,
    access,
    activeTelecomDataset,
    onTabChange,
  });

  function goToTelecomUpload() {
    host.recordActivity({
      type: "telecom_opened",
      message: "Opened telecom upload flow",
      tableName: dashboardTableName,
    });

    push("/dashboard/upload");
  }

  const effectivePeriodRange = sharedOverviewMode ? null : periodRange;
  const dateFrom = effectivePeriodRange?.from ?? "";
  const dateTo = effectivePeriodRange?.to ?? "";
  const comparisonRange = useMemo(() => {
    if (!comparePrevious || !effectivePeriodRange) return null;
    const prev = previousPeriod({
      from: effectivePeriodRange.from,
      to: effectivePeriodRange.to,
    });
    return prev ? { from: prev.from, to: prev.to } : null;
  }, [comparePrevious, effectivePeriodRange]);

  // Period-scoped KPI & previous-period comparison delta for the header summary
  const [periodKpi, setPeriodKpi] = useState<PeriodKPI | null>(null);
  const [previousPeriodKpi, setPreviousPeriodKpi] = useState<PeriodKPI | null>(null);

  useEffect(() => {
    if (
      !dashboardLoaded ||
      !dashboardTableName ||
      !effectivePeriodRange ||
      !mapping?.transactionDate
    ) {
      setPeriodKpi(null);
      setPreviousPeriodKpi(null);
      return;
    }
    let cancelled = false;
    void Promise.all([
      fetchPeriodKPI(
        dashboardTableName,
        mapping,
        effectivePeriodRange.from,
        effectivePeriodRange.to,
      ),
      comparisonRange
        ? fetchPeriodKPI(dashboardTableName, mapping, comparisonRange.from, comparisonRange.to)
        : Promise.resolve(null),
    ])
      .then(([curr, prev]) => {
        if (cancelled) return;
        setPeriodKpi(curr);
        setPreviousPeriodKpi(prev);
      })
      .catch(() => {
        if (!cancelled) {
          setPeriodKpi(null);
          setPreviousPeriodKpi(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, dashboardTableName, effectivePeriodRange, comparisonRange, mapping]);

  const headerTotalTx = periodKpi ? periodKpi.total : (effectiveKpi?.totalTransactions ?? null);
  const headerSuccessRate = periodKpi ? periodKpi.successRate : (effectiveKpi?.successRate ?? null);
  const headerTxDeltaPct =
    comparePrevious && periodKpi && previousPeriodKpi && previousPeriodKpi.total > 0
      ? ((periodKpi.total - previousPeriodKpi.total) / previousPeriodKpi.total) * 100
      : null;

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
    periodRange: effectivePeriodRange,
    dateFrom,
    dateTo,
    comparePrevious: sharedOverviewMode ? false : comparePrevious,
    comparisonRange,
    setPeriodRange,
    resetPeriod,
    replayLoading,
    overviewAnalyticsLoading:
      dashboardLoaded && (analytics.isFetching || (!overviewKpi && !analytics.error)),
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
    runCustomKPIExpr,
    refreshAnalyticsHistory,
    loadAnalyticsFromHistory,
    exportActiveDatabase,
  };

  return (
    <div className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden">
      <AnimatedGridPattern
        numSquares={28}
        maxOpacity={0.2}
        duration={5}
        repeatDelay={1}
        className="-z-10 mask-[radial-gradient(900px_circle_at_center,white,transparent)] opacity-35"
      />

      <div className="sticky top-0 z-10 flex-none border-b border-border bg-background/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:max-w-2xl lg:max-w-3xl">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-linear-to-br from-primary to-primary/80 shadow-sm ring-1 ring-primary/15"
                aria-hidden
              >
                <Signal className="h-5 w-5 text-primary-foreground" />
              </div>
              <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-[1.05rem]">
                Rapport des transactions télécom
              </h1>
            </div>

            <TelecomDatasetPicker
              datasets={telecomDatasets}
              activeDatasetId={activeTelecomDataset?.id ?? null}
              activeDatasetName={effectiveFileName}
              onUpload={goToTelecomUpload}
              onSelect={(id) => {
                if (windowDatasetId) setSelectedWindowDatasetId(id);
                else setActiveDataset(id);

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

            {(effectiveKpi || effectiveReportDate || snapshotedAt) && (
              <div className="flex flex-wrap items-center gap-2">
                {!sharedOverviewMode && <TelecomPeriodBar disabled={!dashboardLoaded} />}
                {effectiveReportDate && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground"
                    title="Date de référence du rapport"
                  >
                    <CalendarDays className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                    {effectiveReportDate}
                  </span>
                )}

                {headerTotalTx !== null && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-medium text-foreground"
                    title="Volume total sur la période active"
                  >
                    <span className="tabular-nums text-primary">{fmtN(headerTotalTx)}</span>
                    <span className="text-muted-foreground">transactions</span>
                    {comparePrevious && effectivePeriodRange && (
                      <span
                        className={cn(
                          "ml-0.5 rounded px-1 py-px text-[10px] font-semibold tabular-nums",
                          headerTxDeltaPct === null
                            ? "bg-muted text-muted-foreground"
                            : headerTxDeltaPct >= 0
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                        )}
                        title={
                          comparisonRange
                            ? `Comparaison vs ${comparisonRange.from} → ${comparisonRange.to}`
                            : "Aucune donnée sur la période précédente"
                        }
                      >
                        {headerTxDeltaPct === null
                          ? "— vs préc."
                          : `${headerTxDeltaPct >= 0 ? "+" : ""}${headerTxDeltaPct.toFixed(1)} %`}
                      </span>
                    )}
                  </span>
                )}

                {effectiveKpi &&
                  analytics.executionTimeMs != null &&
                  analytics.executionTimeMs > 0 && (
                    <span
                      title="Temps d'exécution des requêtes DuckDB"
                      data-testid="telecom-execution-time-badge"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400"
                    >
                      <Zap className="h-3 w-3 shrink-0" aria-hidden />
                      {analytics.executionTimeMs < 1000
                        ? `${analytics.executionTimeMs} ms`
                        : `${(analytics.executionTimeMs / 1000).toFixed(2)} s`}
                    </span>
                  )}

                {headerSuccessRate !== null && (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums",
                      headerSuccessRate >= 90
                        ? "border-emerald-500/25 bg-emerald-500/10"
                        : "border-amber-500/25 bg-amber-500/10",
                      kpiHeaderSuccessRateClass(headerSuccessRate),
                    )}
                    title="Taux de réussite sur la période active"
                  >
                    {fmtPct(headerSuccessRate)} réussite
                  </span>
                )}

                {snapshotedAt && (
                  <span
                    title={`Analyse enregistrée le ${new Date(snapshotedAt).toLocaleString()}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-400"
                  >
                    <HardDrive className="h-3 w-3 shrink-0" aria-hidden />
                    {msAgo(snapshotedAt)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {(dashboardLoaded || sharedOverviewMode) && (
              <TimeTravelAppbarWidget
                hourly={overviewHourly}
                totalTransactions={sumHourlyTransactions(overviewHourly)}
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
        {dashboardLoaded && analytics.error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
          >
            <div>
              <p className="font-semibold">L'analyse du rapport a échoué.</p>
              <p className="text-muted-foreground">
                Les indicateurs ne sont pas disponibles pour le moment.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void analytics.refresh()}
            >
              Réessayer
            </Button>
          </div>
        )}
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
                    {analytics.error && dashboardLoaded ? null : children}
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
            setPendingUnknown(null);
            void saveConfirmedStatuses(confirmed);
          }}
        />
      )}
    </div>
  );
}

export function TelecomLoadingPanel({ label }: { label: string }) {
  return <ScreenLoading label={label} className="py-20" />;
}

function TelecomDatasetPicker({
  datasets,
  activeDatasetId,
  activeDatasetName,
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
  activeDatasetName?: string;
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

  const activeDataset = datasets.find((d) => d.id === activeDatasetId);
  const activeName = activeDatasetName ?? activeDataset?.name;

  return (
    <Select value={activeDatasetId ?? undefined} onValueChange={(val) => onSelect(val)}>
      <SelectTrigger
        className="group h-11 w-full min-w-0 gap-2.5 rounded-xl border-border/70 bg-card/60 py-1.5 pr-3 pl-1.5 text-left shadow-xs transition-colors hover:border-border hover:bg-muted/40 data-[state=open]:border-primary/40 data-[state=open]:bg-muted/40 sm:max-w-xl"
        title={activeName}
        aria-label="Changer de rapport télécom"
      >
        <span
          className="flex size-8 flex-none items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/15 ring-inset"
          aria-hidden
        >
          <Database className="size-4" />
        </span>
        {activeName ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="sr-only">
              <SelectValue>{activeName}</SelectValue>
            </span>
            <span
              className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground"
              aria-hidden
            >
              {activeName}
            </span>
            {activeDataset ? (
              <span
                className="flex-none rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums"
                title={`${activeDataset.rowCount.toLocaleString("fr-FR")} lignes`}
              >
                {compactRowCount.format(activeDataset.rowCount)} lignes
              </span>
            ) : null}
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-[13px]">
            <SelectValue placeholder="Choisir un rapport télécom" />
          </span>
        )}
      </SelectTrigger>
      <SelectContent position="popper" className="w-(--radix-select-trigger-width) min-w-72 p-1">
        {datasets.map((dataset) => (
          <SelectItem key={dataset.id} value={dataset.id} className="rounded-lg py-2 pl-2">
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex size-7 flex-none items-center justify-center rounded-md bg-muted text-muted-foreground"
                aria-hidden
              >
                <Table2 className="size-3.5" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-medium text-foreground">{dataset.name}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {dataset.rowCount.toLocaleString("fr-FR")} lignes
                </span>
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const compactRowCount = new Intl.NumberFormat("fr-FR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
