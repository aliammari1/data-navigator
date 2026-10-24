"use client";

import { BarChart2, Pin } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { buildOption } from "@/features/data-formulator/core/chart-options";
import { useWidgetRegistry } from "@/features/data-formulator/core/widget-registry";
import type { DashboardCardItem } from "@/features/telecom/components/draggable-auto-grid";
import { Section } from "@/features/telecom/components/section";

const ReactEChartsWidget = dynamic(
  () => import("@/features/telecom/components/echart").then((m) => ({ default: m.EChart })),
  { ssr: false },
);

function PinChartButton({
  widgetId,
  title,
  isPinned,
}: {
  widgetId: string;
  title: string;
  isPinned: boolean;
}) {
  const doPinFormulatorWidget = useDashboardHistoryStore((s) => s.doPinFormulatorWidget);
  const doUnpinFormulatorWidget = useDashboardHistoryStore((s) => s.doUnpinFormulatorWidget);

  return (
    <button
      type="button"
      aria-label={
        isPinned
          ? `Désépingler ${title} du tableau de bord`
          : `Épingler ${title} au tableau de bord`
      }
      onClick={() =>
        isPinned ? doUnpinFormulatorWidget(widgetId, title) : doPinFormulatorWidget(widgetId, title)
      }
      title={isPinned ? "Désépingler du tableau de bord" : "Épingler au tableau de bord"}
      className={`absolute right-3 top-3 z-10 grid size-7 place-items-center rounded-lg border transition-all ${
        isPinned
          ? "border-[hsl(var(--win-accent))/30] bg-[hsl(var(--win-accent))/10] text-[hsl(var(--win-accent))] opacity-100"
          : "border-border bg-background/80 text-muted-foreground opacity-0 group-hover:opacity-100"
      } hover:border-[hsl(var(--win-accent))/30] hover:bg-[hsl(var(--win-accent))/10] hover:text-[hsl(var(--win-accent))]`}
    >
      <Pin className={`size-3.5 ${isPinned ? "fill-current" : ""}`} />
    </button>
  );
}

export function useOverviewTabWidgetCards() {
  const { getWidgetsForPage } = useWidgetRegistry();
  const widgets = getWidgetsForPage("telecom-overview");

  return useMemo<DashboardCardItem[]>(
    () =>
      widgets.map((w) => ({
        id: w.id,
        size: w.size,
        node: (
          <div className="group relative">
            <Section title={w.title} icon={<BarChart2 className="w-4 h-4" />}>
              {w.result && w.result.data.length > 0 ? (
                <ReactEChartsWidget
                  option={buildOption(w.chartSpec, w.result.data) ?? {}}
                  height={240}
                />
              ) : (
                <div className="h-48 flex items-center justify-center text-muted-foreground text-xs">
                  Aucune donnée à afficher pour ce graphique.
                </div>
              )}
            </Section>
            <PinChartButton widgetId={w.id} title={w.title} isPinned={Boolean(w.pinnedAt)} />
          </div>
        ),
      })),
    [widgets],
  );
}
