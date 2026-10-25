/**
 * Single import surface for dumb UI: presenters + domain constants.
 * Change rules here (or the modules re-exported below) to refresh every screen.
 */

export { type AgentIntent, agentInsightSeverityClass } from "@/features/telecom/lib/ai-agent";
export { presentTelecomAlerts } from "@/features/telecom/lib/alert-view-model";
export { presentAnomalies } from "@/features/telecom/lib/anomaly-view-model";
export { LEVEL_PRESETS } from "@/features/telecom/lib/canal-compare-model";
export { CANAL_CONFIG } from "@/features/telecom/lib/canal-config";
export { formatCanalDate, parseISODate, toISODate } from "@/features/telecom/lib/canal-dates";
export {
  type CanalMatchKind,
  canalRuleReportGroups,
  comboKey,
  parseCanalRuleReportGroup,
  ruleMatchSummary,
} from "@/features/telecom/lib/canal-rule-domain";
export * from "@/features/telecom/lib/canal-tab-layout";
export {
  attachCanalPresetIcons,
  buildCanalDateFilterModel,
  buildCanalRangePickerModel,
} from "@/features/telecom/lib/canal-tab-view-model";
export {
  CHANNEL_FILTER_GROUPS,
  FILTER_STATUS_OPTIONS,
} from "@/features/telecom/lib/channel-view-model";
export {
  canalShareChartOption,
  hourlyChartOption,
  revenuePieChartModel,
  statusDonutChartOption,
  successGaugeChartModel,
  successRateTrendChartOption,
} from "@/features/telecom/lib/chart-view-models";
export { fmtAverageTicket, fmtCurrencyDinars } from "@/features/telecom/lib/format";
export {
  presentExecutiveChargeAbonnesCard,
  presentKpiStatusStackSegments,
} from "@/features/telecom/lib/kpi-view-model";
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
} from "@/features/telecom/lib/overview-model";
export {
  defaultPeriod,
  type PeriodValue,
  presentDeltaBadge,
  presentPeriodComparisonTable,
  presentTopAccountRows,
} from "@/features/telecom/lib/period-view-model";
export {
  DEFAULT_STATUS_MAPPINGS,
  SEMANTIC_STATUS_HINTS,
  SEMANTIC_STATUS_OPTIONS,
  STATUS_PRESENTATION,
} from "@/features/telecom/lib/status-definitions";
export {
  autoMapStatuses,
  filterSemanticStatusOptions,
  getStatusConfigView,
  hasUnmappedStatuses,
  mergeStatusMappings,
  removeStatusMapping,
  upsertStatusMapping,
} from "@/features/telecom/lib/status-mapping-domain";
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
} from "@/features/telecom/lib/status-presentation";
export {
  canalDetectionModel,
  chartHeightForRows,
  dailyTrendModel,
  sumHourlyTransactions,
  timeTravelSummary,
} from "@/features/telecom/lib/telecom-view-models";
