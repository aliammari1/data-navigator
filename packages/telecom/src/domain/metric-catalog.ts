import type {
  BusinessMetric,
  MetricDimension,
  MetricId,
  MetricNullRule,
  MetricRecipe,
  MetricRecipeParam,
  MetricUnit,
  MetricZeroDenominatorRule,
  OperationalScope,
  ScopeFilter,
} from "@dn/analytics";
import {
  buildBusinessChannelStatusPredicates,
  buildKpiNormalizedSuccessPredicate,
  buildParameterizedPeriodFilter,
  transactionDayExpr,
} from "./queries";
import { canonicalJson, sha256Hex } from "./spec-fingerprint";
import { canalCaseExpr, colExpr, hourExpr, qc, statusNorm } from "./sql";
import { DEFAULT_STATUS_MAPPINGS } from "./status-definitions";
import type { ColumnMapping, StatusMapping } from "./types";

/**
 * Builder-bound metric calculation variants supported by the telecom catalog.
 * - `kpi-normalized`: matches `fetchKPI` (`_status = 'SUCCESS'`).
 * - `channel-voucher-aware`: matches `fetchRawCanalSummaries` (applies Voucher
 *   For Payment Brand 98/99/100 business rules on top of normalized statuses).
 */
export type TelecomMetricVariant = "kpi-normalized" | "channel-voucher-aware";

/**
 * Input required to compile the verified telecom metric catalog and its
 * per-turn executable DuckDB SQL recipes for a frozen `OperationalScope`.
 */
export interface CompileMetricCatalogInput {
  /** DuckDB view or table name backing the active dataset. */
  tableName: string;
  /** Frozen operational scope (period, filters, spec fingerprint, variants). */
  scope: OperationalScope;
  /** Active telecom column mapping. */
  mapping: ColumnMapping;
  /** Active status mapping rules; defaults to `DEFAULT_STATUS_MAPPINGS`. */
  statusMapping?: StatusMapping[];
  /** Optional uppercase set of columns physically present on the table. */
  availableCols?: ReadonlySet<string>;
  /** ISO-4217 currency code for monetary metrics (defaults to `"TND"`). */
  currencyCode?: string;
}

/**
 * Compiled catalog of business metrics and their parameterized SQL recipes.
 */
export interface CompiledMetricCatalog {
  metrics: BusinessMetric[];
  recipes: MetricRecipe[];
}

interface DimensionSpec {
  descriptor: MetricDimension;
  baseExpr: string;
  baseAlias: string;
  groupExpr: string;
  orderByExpr?: string;
}

interface MetricVariantSpec {
  id: MetricId;
  variant: TelecomMetricVariant;
  labelFr: string;
  synonymsFr: string[];
  unit: MetricUnit;
  currencyCode?: string;
  population: string;
  denominator?: string;
  exclusions: string[];
  nullRule: MetricNullRule;
  zeroDenominatorRule: MetricZeroDenominatorRule;
  selectMeasureSql: string;
}

const DEFAULT_CURRENCY_CODE = "TND";
const NULL_BUCKET_LABEL = "(Non renseigné)";

function buildSupportedDimensions(
  mapping: ColumnMapping,
  availableCols?: ReadonlySet<string>,
): DimensionSpec[] {
  const colSet = availableCols ? new Set(availableCols) : undefined;
  const dims: DimensionSpec[] = [
    {
      descriptor: {
        id: "business_channel",
        labelFr: "Canal métier",
        kind: "business-channel",
      },
      baseExpr: canalCaseExpr(mapping, colSet),
      baseAlias: "canal_group",
      groupExpr: `COALESCE(NULLIF(TRIM(CAST(canal_group AS VARCHAR)), ''), '${NULL_BUCKET_LABEL}')`,
    },
    {
      descriptor: {
        id: "status",
        labelFr: "Statut normalisé",
        kind: "raw-column",
      },
      baseExpr: "_status",
      baseAlias: "_status",
      groupExpr: `COALESCE(NULLIF(TRIM(CAST(_status AS VARCHAR)), ''), '${NULL_BUCKET_LABEL}')`,
    },
  ];

  if (mapping.operator?.trim()) {
    dims.push({
      descriptor: {
        id: "operator",
        labelFr: "Opérateur",
        kind: "raw-column",
      },
      baseExpr: `CAST(${colExpr(mapping.operator)} AS VARCHAR)`,
      baseAlias: "_operator",
      groupExpr: `COALESCE(NULLIF(TRIM(_operator), ''), '${NULL_BUCKET_LABEL}')`,
    });
  }

  if (mapping.region?.trim()) {
    dims.push({
      descriptor: {
        id: "region",
        labelFr: "Région",
        kind: "raw-column",
      },
      baseExpr: `CAST(${colExpr(mapping.region)} AS VARCHAR)`,
      baseAlias: "_region",
      groupExpr: `COALESCE(NULLIF(TRIM(_region), ''), '${NULL_BUCKET_LABEL}')`,
    });
  }

  if (mapping.transactionDate?.trim()) {
    dims.push(
      {
        descriptor: {
          id: "day",
          labelFr: "Jour",
          kind: "time",
        },
        baseExpr: `CAST(CAST(${transactionDayExpr(mapping.transactionDate)} AS DATE) AS VARCHAR)`,
        baseAlias: "_day",
        groupExpr: `COALESCE(NULLIF(TRIM(_day), ''), '${NULL_BUCKET_LABEL}')`,
        orderByExpr: "dimension ASC",
      },
      {
        descriptor: {
          id: "hour",
          labelFr: "Heure",
          kind: "time",
        },
        baseExpr: `CAST(${hourExpr(mapping)} AS VARCHAR)`,
        baseAlias: "_hour",
        groupExpr: `COALESCE(NULLIF(TRIM(_hour), ''), '${NULL_BUCKET_LABEL}')`,
        orderByExpr: "TRY_CAST(dimension AS INTEGER) ASC NULLS LAST",
      },
    );
  }

  return dims;
}

function buildParameterizedScopeFilters(
  filters: readonly ScopeFilter[],
  dimensionMap: ReadonlyMap<string, DimensionSpec>,
  startParamIndex: number,
): { clause: string; params: MetricRecipeParam[]; nextParamIndex: number } {
  if (filters.length === 0) {
    return { clause: "", params: [], nextParamIndex: startParamIndex };
  }

  const clauses: string[] = [];
  const params: MetricRecipeParam[] = [];
  let idx = startParamIndex;

  for (const filter of filters) {
    if (filter.values.length === 0) {
      continue;
    }
    const dim = dimensionMap.get(filter.dimensionId);
    if (!dim) {
      continue;
    }
    const placeholders: string[] = [];
    for (const val of filter.values) {
      placeholders.push(`$${idx}`);
      params.push(val);
      idx += 1;
    }
    const sqlOp = filter.op === "not-in" ? "NOT IN" : "IN";
    clauses.push(`${dim.groupExpr} ${sqlOp} (${placeholders.join(", ")})`);
  }

  return {
    clause: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
    nextParamIndex: idx,
  };
}

function buildMetricVariantSpecs(currencyCode: string): MetricVariantSpec[] {
  const kpiSuccess = buildKpiNormalizedSuccessPredicate("_status");
  const { businessSuccess } = buildBusinessChannelStatusPredicates(
    "_status",
    "_brand",
    "canal_group",
  );

  return [
    {
      id: "volume",
      variant: "kpi-normalized",
      labelFr: "Volume de transactions",
      synonymsFr: [
        "volume",
        "nombre de transactions",
        "total transactions",
        "comptage des opérations",
      ],
      unit: "count",
      population: "Toutes les transactions du périmètre actif",
      exclusions: [],
      nullRule: "separate-bucket",
      zeroDenominatorRule: "not-applicable",
      selectMeasureSql: "COUNT(*) AS value",
    },
    {
      id: "successful-transactions",
      variant: "kpi-normalized",
      labelFr: "Transactions réussies (KPI normalisé)",
      synonymsFr: ["transactions réussies", "nombre de succès", "opérations réussies"],
      unit: "count",
      population: "Transactions au statut normalisé SUCCESS (règle KPI globale)",
      exclusions: ["Statuts non-SUCCESS (DECLINED, REFUND, INSTANCE, SUBMITTED, OTHER)"],
      nullRule: "exclude-null",
      zeroDenominatorRule: "not-applicable",
      selectMeasureSql: `COUNT(*) FILTER (WHERE ${kpiSuccess}) AS value`,
    },
    {
      id: "successful-transactions",
      variant: "channel-voucher-aware",
      labelFr: "Transactions réussies (règle canal / voucher)",
      synonymsFr: [
        "transactions réussies par canal",
        "succès canal",
        "succès hors annulation redemption",
      ],
      unit: "count",
      population:
        "Transactions réussies selon la règle métier par canal (Voucher For Payment : Brand 98/99 uniquement)",
      exclusions: [
        "Voucher For Payment Brand 100 (Annulation suite Redemption)",
        "Statuts non-SUCCESS",
      ],
      nullRule: "exclude-null",
      zeroDenominatorRule: "not-applicable",
      selectMeasureSql: `COUNT(*) FILTER (WHERE ${businessSuccess}) AS value`,
    },
    {
      id: "successful-amount",
      variant: "kpi-normalized",
      labelFr: "Montant des transactions réussies (KPI normalisé)",
      // Synonym boundary: never include "revenu" or "chiffre d'affaires".
      synonymsFr: [
        "montant réussi",
        "montant des transactions réussies",
        "somme des montants réussis",
        "montant total réussi",
      ],
      unit: "currency",
      currencyCode,
      population: "Transactions au statut normalisé SUCCESS (règle KPI globale)",
      exclusions: ["Statuts non-SUCCESS", "Montants nuls ou non numériques"],
      nullRule: "exclude-null",
      zeroDenominatorRule: "not-applicable",
      selectMeasureSql: `ROUND(SUM(_amount) FILTER (WHERE ${kpiSuccess}), 3) AS value`,
    },
    {
      id: "successful-amount",
      variant: "channel-voucher-aware",
      labelFr: "Montant des transactions réussies (règle canal / voucher)",
      // Synonym boundary: never include "revenu" or "chiffre d'affaires".
      synonymsFr: [
        "montant réussi par canal",
        "montant des succès canal",
        "montant réussi hors annulation redemption",
      ],
      unit: "currency",
      currencyCode,
      population:
        "Transactions réussies selon la règle métier par canal (Voucher For Payment : Brand 98/99 uniquement)",
      exclusions: [
        "Voucher For Payment Brand 100 (Annulation suite Redemption)",
        "Statuts non-SUCCESS",
        "Montants nuls ou non numériques",
      ],
      nullRule: "exclude-null",
      zeroDenominatorRule: "not-applicable",
      selectMeasureSql: `ROUND(SUM(_amount) FILTER (WHERE ${businessSuccess}), 3) AS value`,
    },
    {
      id: "success-rate",
      variant: "kpi-normalized",
      labelFr: "Taux de réussite (KPI normalisé)",
      synonymsFr: ["taux de réussite", "taux de succès", "pourcentage de réussite"],
      unit: "ratio",
      population: "Toutes les transactions du périmètre actif",
      denominator: "Nombre total de transactions du périmètre actif",
      exclusions: ["Dénominateur nul marqué indisponible (null)"],
      nullRule: "exclude-null",
      zeroDenominatorRule: "unavailable",
      selectMeasureSql: `ROUND(COUNT(*) FILTER (WHERE ${kpiSuccess}) * 100.0 / NULLIF(COUNT(*), 0), 2) AS value, COUNT(*) AS denominator`,
    },
    {
      id: "success-rate",
      variant: "channel-voucher-aware",
      labelFr: "Taux de réussite (règle canal / voucher)",
      synonymsFr: ["taux de réussite par canal", "taux de succès canal"],
      unit: "ratio",
      population:
        "Toutes les transactions du périmètre actif avec numérateur selon la règle métier par canal",
      denominator: "Nombre total de transactions du périmètre actif",
      exclusions: [
        "Voucher For Payment Brand 100 exclu du numérateur",
        "Dénominateur nul marqué indisponible (null)",
      ],
      nullRule: "exclude-null",
      zeroDenominatorRule: "unavailable",
      selectMeasureSql: `ROUND(COUNT(*) FILTER (WHERE ${businessSuccess}) * 100.0 / NULLIF(COUNT(*), 0), 2) AS value, COUNT(*) AS denominator`,
    },
  ];
}

function selectActiveVariantSpecs(
  allSpecs: readonly MetricVariantSpec[],
  metricVariants: OperationalScope["metricVariants"],
): MetricVariantSpec[] {
  const byMetric = new Map<MetricId, MetricVariantSpec[]>();
  for (const spec of allSpecs) {
    const list = byMetric.get(spec.id) ?? [];
    list.push(spec);
    byMetric.set(spec.id, list);
  }

  const selected: MetricVariantSpec[] = [];
  for (const [metricId, variants] of byMetric.entries()) {
    const chosenVariant = metricVariants?.[metricId];
    if (chosenVariant) {
      const exact = variants.filter((v) => v.variant === chosenVariant);
      if (exact.length > 0) {
        selected.push(...exact);
        continue;
      }
    }
    // No default variant when multiple variants apply and `scope.metricVariants[metricId]`
    // is unset: emit all candidate variants so the runtime returns `variant-required`.
    selected.push(...variants);
  }
  return selected;
}

function buildRecipeSql(params: {
  tableName: string;
  mapping: ColumnMapping;
  statusMapping: StatusMapping[];
  availableCols?: ReadonlySet<string>;
  periodClause: string;
  filterClause: string;
  dimensions: readonly DimensionSpec[];
  spec: MetricVariantSpec;
  dimension: DimensionSpec | null;
}): string {
  const {
    tableName,
    mapping,
    statusMapping,
    availableCols,
    periodClause,
    filterClause,
    dimensions,
    spec,
    dimension,
  } = params;

  const colSet = availableCols ? new Set(availableCols) : undefined;
  const sn = statusNorm(mapping, statusMapping);
  const amtExpr = colExpr(mapping.amount);
  const brandExpr =
    colSet && !colSet.has("BRAND_D") ? "CAST(NULL AS INTEGER)" : "TRY_CAST(BRAND_D AS INT)";

  const baseColumns: string[] = [
    `${sn} AS _status`,
    `TRY_CAST(${amtExpr} AS DOUBLE) AS _amount`,
    `${brandExpr} AS _brand`,
  ];

  const addedAliases = new Set<string>(["_status", "_amount", "_brand"]);
  for (const dim of dimensions) {
    if (!addedAliases.has(dim.baseAlias)) {
      baseColumns.push(`${dim.baseExpr} AS ${dim.baseAlias}`);
      addedAliases.add(dim.baseAlias);
    }
  }

  const cte = `WITH base AS (
  SELECT
    ${baseColumns.join(",\n    ")}
  FROM ${qc(tableName)}
  WHERE 1=1${periodClause}
)`;

  if (!dimension) {
    return `${cte}
SELECT
  ${spec.selectMeasureSql}
FROM base
${filterClause}`.trim();
  }

  const orderBy = dimension.orderByExpr ?? "value DESC NULLS LAST, dimension ASC";
  return `${cte}
SELECT
  ${dimension.groupExpr} AS dimension,
  ${spec.selectMeasureSql}
FROM base
${filterClause}
GROUP BY 1
ORDER BY ${orderBy}`.trim();
}

/**
 * Compiles the 4 initial verified telecom metrics (`volume`,
 * `successful-transactions`, `successful-amount`, `success-rate`) and their
 * parameterized single-statement DuckDB `SELECT` recipes for a frozen
 * `OperationalScope`.
 */
export function compileMetricCatalog(input: CompileMetricCatalogInput): CompiledMetricCatalog {
  const {
    tableName,
    scope,
    mapping,
    statusMapping = DEFAULT_STATUS_MAPPINGS,
    availableCols,
    currencyCode = DEFAULT_CURRENCY_CODE,
  } = input;

  const dimensions = buildSupportedDimensions(mapping, availableCols);
  const dimensionMap = new Map<string, DimensionSpec>(dimensions.map((d) => [d.descriptor.id, d]));
  const dimensionDescriptors = dimensions.map((d) => d.descriptor);

  const periodFilter = buildParameterizedPeriodFilter(
    scope.period,
    mapping.transactionDate || "TRANSACTION_DATE",
    1,
  );
  const scopeFilters = buildParameterizedScopeFilters(
    scope.filters,
    dimensionMap,
    periodFilter.nextParamIndex,
  );
  const boundParams: MetricRecipeParam[] = [...periodFilter.params, ...scopeFilters.params];

  const allSpecs = buildMetricVariantSpecs(currencyCode);
  const activeSpecs = selectActiveVariantSpecs(allSpecs, scope.metricVariants);

  const metrics: BusinessMetric[] = [];
  const recipes: MetricRecipe[] = [];

  for (const spec of activeSpecs) {
    const metricDefFingerprint = sha256Hex(
      canonicalJson({
        metricId: spec.id,
        variant: spec.variant,
        specFingerprint: scope.specFingerprint,
        selectMeasureSql: spec.selectMeasureSql,
        currencyCode: spec.currencyCode ?? null,
        nullRule: spec.nullRule,
        zeroDenominatorRule: spec.zeroDenominatorRule,
      }),
    );

    metrics.push({
      id: spec.id,
      variant: spec.variant,
      definitionFingerprint: metricDefFingerprint,
      labelFr: spec.labelFr,
      synonymsFr: [...spec.synonymsFr],
      unit: spec.unit,
      ...(spec.currencyCode ? { currencyCode: spec.currencyCode } : {}),
      population: spec.population,
      ...(spec.denominator ? { denominator: spec.denominator } : {}),
      exclusions: [...spec.exclusions],
      dimensions: dimensionDescriptors,
      nullRule: spec.nullRule,
      zeroDenominatorRule: spec.zeroDenominatorRule,
    });

    const targets: Array<DimensionSpec | null> = [null, ...dimensions];
    for (const targetDim of targets) {
      const dimensionId = targetDim?.descriptor.id ?? null;
      const sql = buildRecipeSql({
        tableName,
        mapping,
        statusMapping,
        availableCols,
        periodClause: periodFilter.clause,
        filterClause: scopeFilters.clause,
        dimensions,
        spec,
        dimension: targetDim,
      });

      const recipeFingerprint = sha256Hex(
        canonicalJson({
          metricDefFingerprint,
          dimensionId,
          sql,
          params: boundParams,
        }),
      );

      recipes.push({
        handle: `${spec.id}:${spec.variant}:${dimensionId ?? "total"}`,
        metricId: spec.id,
        variant: spec.variant,
        definitionFingerprint: recipeFingerprint,
        dimensionId,
        sql,
        params: [...boundParams],
        scope,
      });
    }
  }

  return { metrics, recipes };
}
