/**
 * Single import surface for dumb UI: presenters + domain constants.
 * Change rules here (or the modules re-exported below) to refresh every screen.
 */

export { type AgentIntent, agentInsightSeverityClass } from "./ai-agent";
export { presentTelecomAlerts } from "./alert-view-model";
export { presentAnomalies } from "./anomaly-view-model";
export { LEVEL_PRESETS } from "./canal-compare-model";
export { CANAL_CONFIG } from "./canal-config";
export { formatCanalDate, parseISODate, toISODate } from "./canal-dates";
export * from "./canal-tab-layout";
export {
  attachCanalPresetIcons,
  buildCanalDateFilterModel,
  buildCanalRangePickerModel,
} from "./canal-tab-view-model";
export {
  CHANNEL_FILTER_GROUPS,
  FILTER_STATUS_OPTIONS,
} from "./channel-view-model";
export {
  canalShareChartOption,
  hourlyChartOption,
  revenuePieChartModel,
  statusDonutChartOption,
  successGaugeChartModel,
  successRateTrendChartOption,
} from "./chart-view-models";
export { fmtAverageTicket, fmtCurrencyDinars } from "./format";
export {
  presentExecutiveChargeAbonnesCard,
  presentKpiStatusStackSegments,
} from "./kpi-view-model";
export {
  buildOverviewFlowAuditClipboardText,
  type CanalHierarchyItem,
  compareVolumeNarrative,
  findOverviewHierarchyItem,
  flowMinimapNodeColor,
  flowSlaStrokeColor,
  getDepthSemanticLabel,
  getExecutiveHealth,
  getFlowNodeHealth,
  getOverviewAncestryPath,
  getOverviewStatusPresentation,
  getOverviewSubtreeIds,
  getSlaState,
  presentOverviewDiagnosticPane,
  presentOverviewFlowHourlyBars,
  presentScorecardVolumeShare,
  presentVisibleScorecardChildren,
  type ScorecardSortBy,
  type ScorecardSortDir,
} from "./overview-model";
export {
  defaultPeriod,
  type PeriodValue,
  presentDeltaBadge,
  presentPeriodComparisonTable,
  presentTopAccountRows,
} from "./period-view-model";
export {
  DEFAULT_STATUS_MAPPINGS,
  SEMANTIC_STATUS_HINTS,
  SEMANTIC_STATUS_OPTIONS,
  STATUS_PRESENTATION,
} from "./status-definitions";
export {
  filterSemanticStatusOptions,
  getStatusConfigView,
  hasUnmappedStatuses,
  mergeStatusMappings,
  upsertStatusMapping,
} from "./status-mapping";
export {
  kpiHeaderSuccessRateClass,
  presentStatusBadge,
  type StatusBadgeIconKey,
  SUB_STATUS_PARENT_META,
  slaBenchmarkTextClass,
  slaComplianceLabel,
  slaSuccessRateBadgeClass,
  slaSuccessRateTextClass,
  subStatusPresentation,
  successRateTextClass,
  TELECOM_SLA_TARGET,
  TELECOM_SLA_WARNING,
} from "./status-presentation";
export {
  chartHeightForRows,
  dailyTrendModel,
  sumHourlyTransactions,
  timeTravelSummary,
} from "./telecom-view-models";
