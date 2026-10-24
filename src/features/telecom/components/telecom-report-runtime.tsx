"use client";

import { CalendarDays, Database, HardDrive, Settings2, Signal, Upload, Zap } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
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
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useCurrentPage } from "@/features/collaboration/hooks/use-current-page";
import { ScreenLoading } from "@/features/dashboard-shell/components/screen-state";
import { TimeTravelAppbarWidget } from "@/features/telecom/components/time-travel-appbar";
import {
  TelecomReportRuntimeContext,
  type TelecomReportRuntimeValue,
} from "@/features/telecom/hooks/telecom-report-runtime-context";
import { useSharedOverview } from "@/features/telecom/hooks/use-shared-overview";
import { useTelecomActiveDataset } from "@/features/telecom/hooks/use-telecom-active-dataset";
import { useTelecomAnalytics } from "@/features/telecom/hooks/use-telecom-analytics";
import { useTelecomAnalyticsHistory } from "@/features/telecom/hooks/use-telecom-analytics-history";
import { useTelecomEffectiveReportData } from "@/features/telecom/hooks/use-telecom-effective-report-data";
import { useTelecomPersistAnalytics } from "@/features/telecom/hooks/use-telecom-persist-analytics";
import { useTelecomReplayDay } from "@/features/telecom/hooks/use-telecom-replay-day";
import {
  useTelecomActiveDatasetSession,
  useTelecomReportLegacyMigration,
  useTelecomTableNameRef,
} from "@/features/telecom/hooks/use-telecom-report-bootstrap";
import { useTelecomReportExportSelection } from "@/features/telecom/hooks/use-telecom-report-export-selection";
import { useTelecomReportFetchers } from "@/features/telecom/hooks/use-telecom-report-fetchers";
import { useTelecomReportHistoryActions } from "@/features/telecom/hooks/use-telecom-report-history-actions";
import { useTelecomReportSnapshots } from "@/features/telecom/hooks/use-telecom-report-snapshots";
import { useTelecomSelectedHour } from "@/features/telecom/hooks/use-telecom-time-ui";
import { useTelecomUI } from "@/features/telecom/hooks/use-telecom-ui";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import { getDatasetReportDate } from "@/features/telecom/lib/telecom-dataset";
import {
  kpiHeaderSuccessRateClass,
  mergeStatusMappings,
  sumHourlyTransactions,
} from "@/features/telecom/lib/telecom-presentation";
import { DEFAULT_MAPPING } from "@/features/telecom/store";
import type * as Types from "@/features/telecom/types";
import { useDashboardAccess } from "@/platform/auth/dashboard-access";
import { cn } from "@/shared/utils";
import { ExportPanel } from "./export-panel";
import { TelecomTabStrip } from "./telecom-tab-strip";
import { UnknownStatusDialog } from "./unknown-status-dialog";

export { useTelecomReportRuntime } from "@/features/telecom/hooks/telecom-report-runtime-context";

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
  const router = useRouter();
  const pathname = usePathname();
  const access = useDashboardAccess();
  const activeSubRoute =
    pathname.replace(/^\/dashboard\/telecom-report\/?/, "").split("/")[0] || "overview";
  useCurrentPage(`telecom:${activeSubRoute}`);

  const firstLoad = useRef(true);
  const fileNameRef = useRef("");
  const tableNameRef = useRef("");
  const lastLoadedDatasetIdRef = useRef<string | null>(null);

  const { data: datasets = [] } = useDatasets();
  const { data: activeDataset } = useActiveDataset();
  const [selectedWindowDatasetId, setSelectedWindowDatasetId] = useState(windowDatasetId);
  const activeDatasetId = windowDatasetId ? selectedWindowDatasetId : (activeDataset?.id ?? null);
  const setActiveDatasetMutation = useSetActiveDataset();

  const setTelecomSession = useTelecomSessionStore((state) => state.setSession);
  const addActivity = useActivityStore((state) => state.addEvent);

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
    fetchServiceCodeRows,
    runCustomKPIExpr,
  } = useTelecomReportFetchers(tableNameRef, remoteOverviewRef);

  const analytics = useTelecomAnalytics({
    getTableName,
    mapping,
    loaded: dashboardLoaded,
    statusMapping,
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

            {(effectiveKpi || effectiveReportDate || snapshotedAt) && (
              <div className="flex flex-wrap items-center gap-2">
                {effectiveReportDate && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground"
                    title="Date de référence du rapport"
                  >
                    <CalendarDays className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                    {effectiveReportDate}
                  </span>
                )}

                {effectiveKpi && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-medium text-foreground"
                    title="Volume total sur la période chargée"
                  >
                    <span className="tabular-nums text-primary">
                      {fmtN(effectiveKpi.totalTransactions)}
                    </span>
                    <span className="text-muted-foreground">transactions</span>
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

                {effectiveKpi && (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums",
                      effectiveKpi.successRate >= 90
                        ? "border-emerald-500/25 bg-emerald-500/10"
                        : "border-amber-500/25 bg-amber-500/10",
                      kpiHeaderSuccessRateClass(effectiveKpi.successRate),
                    )}
                    title="Taux de réussite global"
                  >
                    {fmtPct(effectiveKpi.successRate)} réussite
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
            setStatusMapping((prev) => [...prev, ...confirmed]);
            setPendingUnknown(null);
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

  const activeName = activeDatasetName ?? datasets.find((d) => d.id === activeDatasetId)?.name;

  return (
    <Select value={activeDatasetId ?? undefined} onValueChange={(val) => onSelect(val)}>
      <SelectTrigger
        className="relative h-10 w-full min-w-0 rounded-xl border-border/80 bg-muted/30 pl-9 text-left text-xs shadow-xs hover:bg-muted/50 sm:max-w-xl"
        title={activeName}
      >
        <Database
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <span className="block min-w-0 truncate pr-1 font-medium">
          <SelectValue placeholder="Choisir un rapport télécom" />
        </span>
      </SelectTrigger>
      <SelectContent className="max-w-[min(100vw-2rem,28rem)]">
        {datasets.map((dataset) => (
          <SelectItem key={dataset.id} value={dataset.id} className="text-xs">
            <span className="truncate">{dataset.name}</span>
            <span className="text-muted-foreground">
              {" "}
              · {dataset.rowCount.toLocaleString("fr-FR")} lignes
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
