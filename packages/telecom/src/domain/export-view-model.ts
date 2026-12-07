import { KPI_FIELDS } from "./constants";
import { computeAIInsights } from "./insights";
import { revenueGroupRows } from "./revenue-presentation";
import type {
  CanalSummary,
  HourlyRow,
  KPISummary,
  OverviewExportSectionKey,
  StatusRow,
} from "./types";

export function exportPanelModels(
  kpi: KPISummary | null,
  canals: CanalSummary[],
  hourly: HourlyRow[],
  statusData: StatusRow[],
) {
  return {
    insights: kpi ? computeAIInsights(kpi, canals, hourly, statusData).slice(0, 6) : [],
    revenueGroups: revenueGroupRows(canals),
  };
}

export function exportOverviewDatasetFlags(
  selectedOverviewSections: Set<OverviewExportSectionKey>,
  toggles: {
    inclCanals: boolean;
    inclHourly: boolean;
    inclStatus: boolean;
  },
) {
  const has = (key: OverviewExportSectionKey) => selectedOverviewSections.has(key);
  return {
    includeCanalDataset:
      toggles.inclCanals &&
      (has("revenueGroups") ||
        has("canalShare") ||
        has("canalAmount") ||
        has("successRate") ||
        has("canalTable")),
    includeHourlyDataset: toggles.inclHourly && has("hourly"),
    includeStatusDataset: toggles.inclStatus && has("status"),
    includeAssistantDataset: has("assistant"),
    includeDailyTrendDataset: has("dailyTrend"),
  };
}

export function buildKpiExportRows(
  kpi: KPISummary | null,
  selectedKpis: Set<keyof KPISummary>,
): [string, string | number][] {
  if (!kpi) return [];
  return KPI_FIELDS.filter((f) => selectedKpis.has(f.key)).map((f) => {
    const raw = kpi[f.key];
    return [f.label, f.fmt ? f.fmt(raw as number) : String(raw)];
  });
}
