"use client";

import {
  BarChart3,
  CalendarRange,
  CircleDollarSign,
  History,
  LayoutDashboard,
  Network,
  Settings,
  Sparkles,
  Table as TableIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/core/stores/data-store";
import { WINDOW_DROP_EVENT, type WindowDropDetail } from "@/features/desktop/core/dnd";
import { useAppCommands, useRegisterPages } from "@/features/desktop/core/menu/app-commands";
import type { AppPage } from "@/features/desktop/core/menu/types";
import { useWindowId } from "@/features/desktop/core/menu/window-context";
import { askMoudir } from "@/features/desktop/core/moudir-bridge";
import { useDesktopActions } from "@/features/desktop/store/desktop-store";
import { AnalysisTab } from "@/features/telecom/components/analysis-tab";
import { AnalyticsHistoryTab } from "@/features/telecom/components/analytics-history-tab";
import { CanalTab } from "@/features/telecom/components/canal-tab";
import { ConfigTab } from "@/features/telecom/components/config-tab";
import { OverviewTab } from "@/features/telecom/components/overview-tab";
import { PeriodStudioTab } from "@/features/telecom/components/period-studio-tab";
import { RawDataTab } from "@/features/telecom/components/raw-data-tab";
import { RevenueTab } from "@/features/telecom/components/revenue-tab";
import {
  TelecomLoadingPanel,
  TelecomReportRuntimeProvider,
  useTelecomReportRuntime,
} from "@/features/telecom/components/telecom-report-runtime";

/** Separate component so useEffect is called unconditionally (Rules of Hooks). */
function HistoryTabContent() {
  const report = useTelecomReportRuntime();
  useEffect(() => {
    void report.refreshAnalyticsHistory();
  }, [report.refreshAnalyticsHistory]);
  return (
    <AnalyticsHistoryTab
      entries={report.analyticsHistory}
      onRefresh={report.refreshAnalyticsHistory}
      onLoad={report.loadAnalyticsFromHistory}
      onExportDatabase={report.exportActiveDatabase}
    />
  );
}

/**
 * Renders the correct telecom report tab content.
 * Must be mounted inside TelecomReportRuntimeProvider.
 */
function TelecomTabContent({ activeTab }: { activeTab: string }) {
  const report = useTelecomReportRuntime();

  switch (activeTab) {
    case "overview":
      return (
        <OverviewTab
          kpi={report.overviewKpi}
          canals={report.overviewCanals}
          hourly={report.overviewHourly}
          statusData={report.overviewStatusData}
          m={report.mapping}
          selectedKpis={report.selectedKpis}
          toggleKpi={report.toggleKpi}
          selectedOverviewSections={report.selectedOverviewSections}
          toggleOverviewSection={report.toggleOverviewSection}
          fetchDailyTrend={
            report.sharedOverviewMode
              ? async () => []
              : () => report.fetchDailyTrend(report.mapping)
          }
          leafStats={report.overviewLeafStats}
          loading={
            report.replayLoading || !report.dashboardLoaded || report.overviewAnalyticsLoading
          }
        />
      );

    case "canals":
      if (!report.dashboardLoaded)
        return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
      return (
        <CanalTab
          getTableName={report.getTableName}
          mapping={report.mapping}
          key={report.dashboardTableName}
        />
      );

    case "revenue":
      if (!report.dashboardLoaded)
        return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
      return (
        <RevenueTab
          getTableName={report.getTableName}
          mapping={report.mapping}
          dateFrom={report.replayDate ?? ""}
          dateTo={report.replayDate ?? ""}
          key={report.dashboardTableName}
        />
      );

    case "analysis":
      if (!report.kpi) return <TelecomLoadingPanel label="Chargement de l'analyse…" />;
      return (
        <AnalysisTab
          operators={report.operators}
          regions={report.regions}
          hourly={report.hourly}
          kpi={report.kpi}
          m={report.mapping}
          fetchOperators={report.fetchOperators}
          fetchRegions={report.fetchRegions}
          fetchOperatorsForGroup={report.fetchOperatorsForGroup}
          fetchDestinationsForGroup={report.fetchDestinationsForGroup}
          fetchRegionsForGroup={report.fetchRegionsForGroup}
          fetchCanalHourlyMatrix={report.fetchCanalHourlyMatrix}
        />
      );

    case "grid":
      return (
        <RawDataTab
          m={report.mapping}
          operators={report.operators}
          regions={report.regions}
          statusMapping={report.statusMapping}
          tableName={report.dashboardTableName}
          fetchFiltered={report.fetchFiltered}
          fetchFilteredCount={report.fetchFilteredCount}
          fetchFilteredPage={report.fetchFilteredPage}
          fetchCustomerProfile={report.fetchCustomerProfile}
        />
      );

    case "period":
      return <PeriodStudioTab table={report.dashboardTableName} mapping={report.mapping} />;

    case "history":
      return <HistoryTabContent />;

    case "config":
      if (!report.kpi) return <TelecomLoadingPanel label="Chargement de la configuration…" />;
      return (
        <div className="space-y-4">
          <ConfigTab
            m={report.mapping}
            rawStatuses={report.rawStatuses}
            statusMapping={report.statusMapping}
            onStatusMappingChange={report.setStatusMapping}
            tableName={report.dashboardTableName}
            fetchServiceCodeRows={report.fetchServiceCodeRows}
          />
        </div>
      );

    default:
      return null;
  }
}

/** The screen's tabs, surfaced in the desktop Affichage (View) menu. */
const TELECOM_PAGES: AppPage[] = [
  { id: "overview", label: "Vue d'ensemble", icon: LayoutDashboard },
  { id: "canals", label: "Canaux", icon: Network },
  { id: "revenue", label: "Revenu", icon: CircleDollarSign },
  { id: "analysis", label: "Analyse", icon: BarChart3 },
  { id: "grid", label: "Données brutes", icon: TableIcon },
  { id: "period", label: "Studio période", icon: CalendarRange },
  { id: "history", label: "Historique", icon: History },
  { id: "config", label: "Configuration", icon: Settings },
];

/**
 * Bridges the desktop menu's "Rapport" commands to the runtime handlers. Mounted
 * inside the runtime provider so it can read `useTelecomReportRuntime`.
 */
function TelecomMenuBridge() {
  const report = useTelecomReportRuntime();
  const { openApp } = useDesktopActions();

  useAppCommands("telecom", {
    export: () => void report.exportActiveDatabase(),
    "refresh-history": () => void report.refreshAnalyticsHistory(),
    "ask-moudir": () => {
      askMoudir(
        "Analyse le rapport de télécommunications en cours : présente une synthèse des volumes, du taux de réussite global et des anomalies majeures.",
        {
          openApp,
          datasetId: report.dashboardTableName,
        },
      );
    },
  });
  return null;
}

function TelecomDesktopActionBar({ onAskMoudir }: { onAskMoudir: () => void }) {
  const report = useTelecomReportRuntime();
  return (
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-border/40 bg-muted/20 px-3 text-xs gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-semibold text-foreground text-[11px] truncate">Rapport Télécom</span>
        <span className="text-muted-foreground text-[11px] hidden sm:inline">·</span>
        <span className="font-mono text-muted-foreground text-[11px] truncate hidden sm:inline">
          {report.dashboardFileName || "DailyTransactions"}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          className="h-6 gap-1.5 px-2 text-[11px] text-primary hover:bg-primary/10"
          onClick={onAskMoudir}
          title="Poser une question à Moudir sur ces données"
        >
          <Sparkles className="size-3 text-primary" />
          <span className="hidden md:inline">Demander à Moudir</span>
        </Button>
      </div>
    </div>
  );
}

export function TelecomDesktopScreen({ datasetId }: { datasetId?: string }) {
  const [activeTab, setActiveTab] = useState("overview");
  const [currentDatasetId, setCurrentDatasetId] = useState<string | undefined>(datasetId);
  const windowId = useWindowId();
  const { openApp } = useDesktopActions();

  useRegisterPages(windowId, TELECOM_PAGES, activeTab);
  useAppCommands("telecom", {
    navigate: (payload) => {
      const pageId = (payload as { pageId?: string } | undefined)?.pageId;
      if (pageId) setActiveTab(pageId);
    },
  });

  // Cross-window drag-and-drop: dropping datasets or files onto Telecom
  useEffect(() => {
    const handleWindowDrop = (e: Event) => {
      const detail = (e as CustomEvent<WindowDropDetail>).detail;
      if (!detail) return;
      if (
        (detail.windowId && detail.windowId === windowId) ||
        (detail.appId && detail.appId === "telecom") ||
        (!detail.windowId && !detail.appId)
      ) {
        if (detail.payload?.kind === "dataset") {
          const dsName = detail.payload.label || detail.payload.id;
          setCurrentDatasetId(detail.payload.id);
          useDataStore.getState().setActiveDataset(detail.payload.id);
          toast.success(`Jeu de données « ${dsName} » chargé dans le Rapport Télécom`);
        } else if (detail.payload?.kind === "file") {
          const fileName = detail.payload.label || "Fichier";
          if (fileName.toLowerCase().endsWith(".pdf")) {
            toast.info(`Rapport PDF « ${fileName} »`, {
              action: {
                label: "Ouvrir",
                onClick: () => openApp("pdf-viewer", { props: { fileId: detail.payload?.id } }),
              },
            });
          } else {
            toast.success(`Fichier « ${fileName} » associé au contexte Télécom`);
          }
        }
      }
    };

    window.addEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
    return () => window.removeEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
  }, [windowId, openApp]);

  const handleAskMoudir = useCallback(() => {
    askMoudir(
      "Analyse le rapport de télécommunications en cours : présente une synthèse des volumes, du taux de réussite global et des anomalies majeures.",
      {
        openApp,
        datasetId: currentDatasetId,
      },
    );
  }, [openApp, currentDatasetId]);

  return (
    <TelecomReportRuntimeProvider
      activeTab={activeTab}
      onTabChange={setActiveTab}
      windowDatasetId={currentDatasetId}
    >
      <TelecomMenuBridge />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <TelecomDesktopActionBar onAskMoudir={handleAskMoudir} />
        <div className="min-h-0 flex-1 overflow-auto">
          <TelecomTabContent activeTab={activeTab} />
        </div>
      </div>
    </TelecomReportRuntimeProvider>
  );
}
