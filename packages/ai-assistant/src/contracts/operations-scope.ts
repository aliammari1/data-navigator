import type {
  EvaluateMetricErrorCode,
  MetricDimension,
  MetricId,
  MetricRecipe,
  MetricUnit,
  OperationalScope,
  ResultCompleteness,
  ResultField,
  ResultRow,
} from "@dn/analytics";

export type {
  BusinessMetric,
  ComparisonRule,
  EvaluateMetricErrorCode,
  MetricDimension,
  MetricDimensionKind,
  MetricId,
  MetricNullRule,
  MetricRecipe,
  MetricRecipeParam,
  MetricUnit,
  MetricZeroDenominatorRule,
  OperationalComparison,
  OperationalPeriod,
  OperationalScope,
  ResultCellValue,
  ResultCompleteness,
  ResultField,
  ResultFieldRole,
  ResultReferenceOwnerKind,
  ResultRow,
  ResultSourceKind,
  ScopeFilter,
  SnapshotProvenance,
  VerifiedResult,
} from "@dn/analytics";

/**
 * Input payload for `moudir_register_turn_recipes`, registering compiled
 * per-turn metric recipes with the runtime for a frozen operational scope.
 */
export interface RegisterTurnRecipesInput {
  v: 1;
  conversationId: string;
  turnId: string;
  scopeRevision: number;
  scope: OperationalScope;
  recipes: MetricRecipe[];
}

/**
 * Output payload returned by `moudir_register_turn_recipes`.
 */
export interface RegisterTurnRecipesOutput {
  v: 1;
  handles: string[];
}

/**
 * Pagination parameters for reading rows from a persisted `VerifiedResult`.
 */
export interface AnalysisResultPage {
  offset: number;
  size: number;
}

/**
 * Input payload for `analysis_result_get` (renderer-only read of a persisted result).
 */
export interface AnalysisResultGetInput {
  resultId: string;
  page?: AnalysisResultPage;
}

/**
 * Single catalog entry returned by the model-facing `list_metrics` tool.
 */
export interface ListMetricsEntry {
  handle: string;
  metricId: MetricId;
  variant: string;
  labelFr: string;
  unit: MetricUnit;
  currencyCode?: string;
  dimensions: MetricDimension[];
}

/**
 * Output payload returned by the model-facing `list_metrics` tool.
 */
export interface ListMetricsOutput {
  v: 1;
  scope: OperationalScope;
  metrics: ListMetricsEntry[];
}

/**
 * Input payload for the model-facing `evaluate_metric` tool.
 */
export interface EvaluateMetricInput {
  metric: string;
  dimension?: string;
  compare?: boolean;
  sort?: "asc" | "desc";
  limit?: number;
}

/**
 * French definition summary returned inline with `evaluate_metric` output
 * so the model and UI can explain how a metric was calculated.
 */
export interface MetricDefinitionSummary {
  labelFr: string;
  population: string;
  denominator?: string;
  exclusions: string[];
}

/**
 * Candidate variant presented when `evaluate_metric` returns `variant-required`.
 */
export interface EvaluateMetricVariantCandidate {
  variant: string;
  labelFr: string;
  definitionFr: string;
}

/**
 * Structured error payload for `evaluate_metric` failures.
 */
export interface EvaluateMetricError {
  code: EvaluateMetricErrorCode;
  messageFr: string;
  candidates?: EvaluateMetricVariantCandidate[];
}

/**
 * Output payload returned by the model-facing `evaluate_metric` tool.
 */
export interface EvaluateMetricOutput {
  v: 1;
  resultId: string;
  fields: ResultField[];
  rows: ResultRow[];
  rowCountTotal: number;
  truncated: boolean;
  completeness: ResultCompleteness;
  definition: MetricDefinitionSummary;
}

/**
 * Provenance category for a chart artifact rendered in Moudir chat.
 */
export type ChartArtifactSourceKind = "verified-result" | "legacy-dataset" | "explicit-synthetic";

/**
 * Presentation-only options applied to a chart without re-querying or regenerating data.
 */
export interface ChartPresentation {
  chartType?: "bar" | "line" | "pie" | "area" | "scatter" | "horizontal-bar" | "kpi";
  title?: string;
  sort?: "asc" | "desc" | "none";
  limit?: number;
  showLegend?: boolean;
  showLabels?: boolean;
}

/**
 * Structured follow-up action triggered from a selected chart point.
 */
export type ChartSelectionAction = "comparer" | "decomposer" | "expliquer" | "voir-calcul";

/**
 * Structured payload emitted when a user selects a chart point action.
 */
export interface ChartSelection {
  resultId: string;
  fieldId: string;
  value: string;
  action: ChartSelectionAction;
}

/**
 * Availability status of the active operational scope in Moudir chat.
 */
export type ChatScopeStatus = "ready" | "stale-generation" | "unavailable";

/**
 * Versioned operational scope state tracked by the Moudir chat UI.
 */
export interface ChatScopeState {
  revision: number;
  scope: OperationalScope | null;
  status: ChatScopeStatus;
}
