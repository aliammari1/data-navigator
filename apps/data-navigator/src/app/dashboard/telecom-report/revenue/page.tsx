"use client";

import { RevenueTab } from "@/features/telecom/components/revenue-tab";
import {
  TelecomLoadingPanel,
  useTelecomReportRuntime,
} from "@/features/telecom/components/telecom-report-runtime";

export default function RevenuePage() {
  const report = useTelecomReportRuntime();

  if (!report.dashboardLoaded && !report.sharedOverviewMode) {
    return <TelecomLoadingPanel label="Patientez, chargement de la table…" />;
  }

  if (report.sharedOverviewMode) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">Revenu</h2>
          </div>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-6 text-center shadow-2xs">
          <p className="text-sm font-semibold text-foreground">
            Revenu indisponible en mode partagé
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Les KPI de revenu exigent un ensemble de données local. Ouvrez le rapport avec votre
            propre jeu de données pour consulter la ventilation Revenu / Non Revenu.
          </p>
        </div>
      </div>
    );
  }

  return (
    <RevenueTab
      getTableName={report.getTableName}
      mapping={report.mapping}
      canals={report.canals}
      key={report.dashboardTableName}
    />
  );
}
