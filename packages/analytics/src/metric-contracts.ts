/**
 * Canonical metric identifiers supported by the Moudir operations metric catalog.
 */
export type MetricId = "volume" | "successful-transactions" | "successful-amount" | "success-rate";

/**
 * Measurement unit for a metric or result measure field.
 */
export type MetricUnit = "count" | "currency" | "ratio";

/**
 * Classification of a breakdown dimension offered by a business metric.
 */
export type MetricDimensionKind = "business-channel" | "raw-column" | "time";

/**
 * Rule governing how null values are handled during metric aggregation.
 */
export type MetricNullRule = "exclude-null" | "separate-bucket" | "propagate-null";

/**
 * Rule governing how a zero denominator is represented for ratio metrics.
 */
export type MetricZeroDenominatorRule = "unavailable" | "not-applicable";

/**
 * Supported comparison period strategy for an operational analysis.
 */
export type ComparisonRule =
  | "none"
  | "previous-period"
  | "previous-day"
  | "same-day-last-week"
  | "custom";

/**
 * Origin of a persisted analysis result.
 */
export type ResultSourceKind = "verified-metric" | "report-snapshot" | "raw-sql";

/**
 * Role of a column in a verified result table.
 */
export type ResultFieldRole = "dimension" | "measure";

/**
 * Entity category that holds a live reference to a persisted result.
 */
export type ResultReferenceOwnerKind = "message" | "pin" | "brief" | "finding" | "refresh-run";

/**
 * Structured error codes returned when metric evaluation cannot proceed.
 */
export type EvaluateMetricErrorCode =
  | "unknown-metric"
  | "unsupported-dimension"
  | "stale-generation"
  | "definition-unavailable"
  | "variant-required"
  | "zero-denominator";

/**
 * JSON-serializable scalar parameter bound into a compiled metric SQL recipe.
 */
export type MetricRecipeParam = string | number | boolean | null;

/**
 * JSON-serializable scalar cell value stored in a verified result row.
 */
export type ResultCellValue = string | number | boolean | null;

/**
 * Single row in a verified result table, keyed by `ResultField.id`.
 */
export type ResultRow = Record<string, ResultCellValue>;

/**
 * Half-open local date interval (`[start, end)`) anchored to an explicit IANA timezone.
 */
export interface OperationalPeriod {
  start: string;
  end: string;
  timezone: string;
}

/**
 * Comparison window specification attached to an operational scope.
 */
export interface OperationalComparison {
  rule: ComparisonRule;
  start?: string;
  end?: string;
}

/**
 * Catalog-dimension filter included in an operational scope.
 */
export interface ScopeFilter {
  dimensionId: string;
  op: "in" | "not-in";
  values: string[];
}

/**
 * Frozen description of the dataset, period, comparison, population, filters,
 * specification fingerprint, and explicit metric variant choices for one analysis.
 */
export interface OperationalScope {
  v: 1;
  datasetId: string;
  datasetGeneration: string;
  period: OperationalPeriod;
  comparison: OperationalComparison;
  population: string;
  filters: ScopeFilter[];
  specFingerprint: string;
  metricVariants?: Partial<Record<MetricId, string>>;
}

/**
 * Breakdown dimension supported by a business metric.
 */
export interface MetricDimension {
  id: string;
  labelFr: string;
  kind: MetricDimensionKind;
}

/**
 * Compiled catalog entry describing a single business metric and its variant.
 */
export interface BusinessMetric {
  id: MetricId;
  variant: string;
  definitionFingerprint: string;
  labelFr: string;
  synonymsFr: string[];
  unit: MetricUnit;
  currencyCode?: string;
  population: string;
  denominator?: string;
  exclusions: string[];
  dimensions: MetricDimension[];
  nullRule: MetricNullRule;
  zeroDenominatorRule: MetricZeroDenominatorRule;
}

/**
 * Ephemeral, per-turn executable SQL recipe registered with the runtime for one metric.
 */
export interface MetricRecipe {
  handle: string;
  metricId: MetricId;
  variant: string;
  definitionFingerprint: string;
  dimensionId: string | null;
  sql: string;
  params: MetricRecipeParam[];
  scope: OperationalScope;
}

/**
 * Schema descriptor for one column in a `VerifiedResult`.
 */
export interface ResultField {
  id: string;
  labelFr: string;
  unit: MetricUnit | null;
  role: ResultFieldRole;
  currencyCode?: string;
}

/**
 * Data completeness and caveat metadata recorded alongside a verified result.
 */
export interface ResultCompleteness {
  complete: boolean;
  incompleteDays?: string[];
  unequalComparisonCoverage?: boolean;
  mixedCurrency?: boolean;
  nullCategoryCount?: number;
  zeroDenominatorCount?: number;
  reason?: string;
}

/**
 * Immutable persisted output of a verified metric evaluation, report snapshot, or raw query.
 */
export interface VerifiedResult {
  v: 1;
  id: string;
  sourceKind: ResultSourceKind;
  metricId: MetricId | null;
  metricVariant: string | null;
  definitionFingerprint: string | null;
  dimensionId: string | null;
  scope: OperationalScope;
  fields: ResultField[];
  rows: ResultRow[];
  rowCountTotal: number;
  truncated: boolean;
  completeness: ResultCompleteness;
  queryText: string;
  createdAt: number;
}

/**
 * Provenance descriptor linking a report-snapshot result back to its source report and dataset.
 */
export interface SnapshotProvenance {
  v: 1;
  reportId: string;
  specFingerprint: string;
  datasetId: string;
  datasetGeneration: string;
  period: OperationalPeriod;
  capturedAt: number;
  sectionId?: string;
}

const METRIC_IDS: ReadonlySet<string> = new Set<MetricId>([
  "volume",
  "successful-transactions",
  "successful-amount",
  "success-rate",
]);

const COMPARISON_RULES: ReadonlySet<string> = new Set<ComparisonRule>([
  "none",
  "previous-period",
  "previous-day",
  "same-day-last-week",
  "custom",
]);

const RESULT_SOURCE_KINDS: ReadonlySet<string> = new Set<ResultSourceKind>([
  "verified-metric",
  "report-snapshot",
  "raw-sql",
]);

const METRIC_UNITS: ReadonlySet<string> = new Set<MetricUnit>(["count", "currency", "ratio"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isRecipeParam(value: unknown): value is MetricRecipeParam {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

/**
 * Returns true if `value` is a known `MetricId`.
 */
export function isMetricId(value: unknown): value is MetricId {
  return typeof value === "string" && METRIC_IDS.has(value);
}

/**
 * Validates that an unknown JSON value conforms to `OperationalScope` (v1).
 */
export function isOperationalScope(value: unknown): value is OperationalScope {
  if (!isRecord(value) || value.v !== 1) {
    return false;
  }
  if (
    typeof value.datasetId !== "string" ||
    typeof value.datasetGeneration !== "string" ||
    typeof value.population !== "string" ||
    typeof value.specFingerprint !== "string"
  ) {
    return false;
  }
  if (!isRecord(value.period)) {
    return false;
  }
  if (
    typeof value.period.start !== "string" ||
    typeof value.period.end !== "string" ||
    typeof value.period.timezone !== "string"
  ) {
    return false;
  }
  if (
    !isRecord(value.comparison) ||
    typeof value.comparison.rule !== "string" ||
    !COMPARISON_RULES.has(value.comparison.rule)
  ) {
    return false;
  }
  if (
    (value.comparison.start !== undefined && typeof value.comparison.start !== "string") ||
    (value.comparison.end !== undefined && typeof value.comparison.end !== "string")
  ) {
    return false;
  }
  if (!Array.isArray(value.filters)) {
    return false;
  }
  for (const filter of value.filters) {
    if (
      !isRecord(filter) ||
      typeof filter.dimensionId !== "string" ||
      (filter.op !== "in" && filter.op !== "not-in") ||
      !isStringArray(filter.values)
    ) {
      return false;
    }
  }
  if (value.metricVariants !== undefined) {
    if (!isRecord(value.metricVariants)) {
      return false;
    }
    for (const [key, variant] of Object.entries(value.metricVariants)) {
      if (!isMetricId(key) || typeof variant !== "string") {
        return false;
      }
    }
  }
  return true;
}

/**
 * Validates that an unknown JSON value conforms to `MetricRecipe`.
 */
export function isMetricRecipe(value: unknown): value is MetricRecipe {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.handle === "string" &&
    isMetricId(value.metricId) &&
    typeof value.variant === "string" &&
    typeof value.definitionFingerprint === "string" &&
    (value.dimensionId === null || typeof value.dimensionId === "string") &&
    typeof value.sql === "string" &&
    Array.isArray(value.params) &&
    value.params.every(isRecipeParam) &&
    isOperationalScope(value.scope)
  );
}

/**
 * Validates that an unknown JSON value conforms to `VerifiedResult` (v1).
 */
export function isVerifiedResult(value: unknown): value is VerifiedResult {
  if (!isRecord(value) || value.v !== 1) {
    return false;
  }
  if (
    typeof value.id !== "string" ||
    typeof value.sourceKind !== "string" ||
    !RESULT_SOURCE_KINDS.has(value.sourceKind) ||
    (value.metricId !== null && !isMetricId(value.metricId)) ||
    (value.metricVariant !== null && typeof value.metricVariant !== "string") ||
    (value.definitionFingerprint !== null && typeof value.definitionFingerprint !== "string") ||
    (value.dimensionId !== null && typeof value.dimensionId !== "string") ||
    !isOperationalScope(value.scope) ||
    !Array.isArray(value.fields) ||
    !Array.isArray(value.rows) ||
    typeof value.rowCountTotal !== "number" ||
    typeof value.truncated !== "boolean" ||
    !isRecord(value.completeness) ||
    typeof value.completeness.complete !== "boolean" ||
    typeof value.queryText !== "string" ||
    typeof value.createdAt !== "number"
  ) {
    return false;
  }
  for (const field of value.fields) {
    if (
      !isRecord(field) ||
      typeof field.id !== "string" ||
      typeof field.labelFr !== "string" ||
      (field.unit !== null && (typeof field.unit !== "string" || !METRIC_UNITS.has(field.unit))) ||
      (field.role !== "dimension" && field.role !== "measure")
    ) {
      return false;
    }
  }
  for (const row of value.rows) {
    if (!isRecord(row)) {
      return false;
    }
    for (const cell of Object.values(row)) {
      if (!isRecipeParam(cell)) {
        return false;
      }
    }
  }
  return true;
}
