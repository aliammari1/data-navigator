import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  BusinessMetric as DistBusinessMetric,
  ComparisonRule as DistComparisonRule,
  EvaluateMetricErrorCode as DistEvaluateMetricErrorCode,
  MetricDimension as DistMetricDimension,
  MetricDimensionKind as DistMetricDimensionKind,
  MetricId as DistMetricId,
  MetricNullRule as DistMetricNullRule,
  MetricRecipe as DistMetricRecipe,
  MetricRecipeParam as DistMetricRecipeParam,
  MetricUnit as DistMetricUnit,
  MetricZeroDenominatorRule as DistMetricZeroDenominatorRule,
  OperationalComparison as DistOperationalComparison,
  OperationalPeriod as DistOperationalPeriod,
  OperationalScope as DistOperationalScope,
  ResultCellValue as DistResultCellValue,
  ResultCompleteness as DistResultCompleteness,
  ResultField as DistResultField,
  ResultFieldRole as DistResultFieldRole,
  ResultReferenceOwnerKind as DistResultReferenceOwnerKind,
  ResultRow as DistResultRow,
  ResultSourceKind as DistResultSourceKind,
  ScopeFilter as DistScopeFilter,
  SnapshotProvenance as DistSnapshotProvenance,
  VerifiedResult as DistVerifiedResult,
} from "../dist/index.js";
import {
  isMetricId as distIsMetricId,
  isMetricRecipe as distIsMetricRecipe,
  isOperationalScope as distIsOperationalScope,
  isVerifiedResult as distIsVerifiedResult,
} from "../dist/index.js";
import {
  type BusinessMetric,
  type ComparisonRule,
  type EvaluateMetricErrorCode,
  isMetricId,
  isMetricRecipe,
  isOperationalScope,
  isVerifiedResult,
  type MetricDimension,
  type MetricDimensionKind,
  type MetricId,
  type MetricNullRule,
  type MetricRecipe,
  type MetricRecipeParam,
  type MetricUnit,
  type MetricZeroDenominatorRule,
  type OperationalComparison,
  type OperationalPeriod,
  type OperationalScope,
  type ResultCellValue,
  type ResultCompleteness,
  type ResultField,
  type ResultFieldRole,
  type ResultReferenceOwnerKind,
  type ResultRow,
  type ResultSourceKind,
  type ScopeFilter,
  type SnapshotProvenance,
  type VerifiedResult,
} from "../src/index.js";

const SAMPLE_SCOPE_JSON = JSON.stringify({
  v: 1,
  datasetId: "ds_synth_ops_01",
  datasetGeneration: "gen_synth_0001",
  period: {
    start: "2026-12-03",
    end: "2026-12-04",
    timezone: "Africa/Tunis",
  },
  comparison: {
    rule: "previous-day",
    start: "2026-12-02",
    end: "2026-12-03",
  },
  population: "business-channel-transactions",
  filters: [
    {
      dimensionId: "business-channel",
      op: "in",
      values: ["USSD", "App Mobile"],
    },
  ],
  specFingerprint: "sha256:0000000000000000000000000000000000000000000000000000000000000001",
  metricVariants: {
    "successful-amount": "channel-voucher-aware",
  },
});

const SAMPLE_RECIPE_JSON = JSON.stringify({
  handle: "m_synth_7f01a2b3",
  metricId: "successful-amount",
  variant: "channel-voucher-aware",
  definitionFingerprint: "sha256:1111111111111111111111111111111111111111111111111111111111111111",
  dimensionId: "business-channel",
  sql: 'SELECT business_channel AS "business-channel", SUM(amount_tnd) AS "successful-amount" FROM dataset_view WHERE tx_date >= ? AND tx_date < ? AND status = ? GROUP BY business_channel ORDER BY "successful-amount" DESC LIMIT 50',
  params: ["2026-12-03", "2026-12-04", "SUCCESS"],
  scope: JSON.parse(SAMPLE_SCOPE_JSON),
});

const SAMPLE_RESULT_JSON = JSON.stringify({
  v: 1,
  id: "01950000-0000-7000-8000-000000000001",
  sourceKind: "verified-metric",
  metricId: "successful-amount",
  metricVariant: "channel-voucher-aware",
  definitionFingerprint: "sha256:1111111111111111111111111111111111111111111111111111111111111111",
  dimensionId: "business-channel",
  scope: JSON.parse(SAMPLE_SCOPE_JSON),
  fields: [
    {
      id: "business-channel",
      labelFr: "Canal métier",
      unit: null,
      role: "dimension",
    },
    {
      id: "successful-amount",
      labelFr: "Montant réussi",
      unit: "currency",
      role: "measure",
      currencyCode: "TND",
    },
  ],
  rows: [
    {
      "business-channel": "USSD",
      "successful-amount": 1200.5,
    },
    {
      "business-channel": "App Mobile",
      "successful-amount": 450.25,
    },
  ],
  rowCountTotal: 2,
  truncated: false,
  completeness: {
    complete: true,
    incompleteDays: [],
    unequalComparisonCoverage: false,
    mixedCurrency: false,
    nullCategoryCount: 0,
    zeroDenominatorCount: 0,
  },
  queryText:
    'SELECT business_channel AS "business-channel", SUM(amount_tnd) AS "successful-amount" FROM dataset_view WHERE tx_date >= ? AND tx_date < ? AND status = ? GROUP BY business_channel ORDER BY "successful-amount" DESC LIMIT 50',
  createdAt: 1796342400000,
});

describe("operations metric contracts", () => {
  it("validates OperationalScope v1 payloads", () => {
    const parsed: unknown = JSON.parse(SAMPLE_SCOPE_JSON);
    expect(isOperationalScope(parsed)).toBe(true);
    const scope = parsed as OperationalScope;
    expect({
      v: scope.v,
      datasetId: scope.datasetId,
      datasetGeneration: scope.datasetGeneration,
      timezone: scope.period.timezone,
      comparisonRule: scope.comparison.rule,
      filterCount: scope.filters.length,
      variant: scope.metricVariants?.["successful-amount"],
    }).toEqual({
      v: 1,
      datasetId: "ds_synth_ops_01",
      datasetGeneration: "gen_synth_0001",
      timezone: "Africa/Tunis",
      comparisonRule: "previous-day",
      filterCount: 1,
      variant: "channel-voucher-aware",
    });
  });

  it("validates MetricRecipe payloads", () => {
    const parsed: unknown = JSON.parse(SAMPLE_RECIPE_JSON);
    expect(isMetricRecipe(parsed)).toBe(true);
    const recipe = parsed as MetricRecipe;
    expect({
      handle: recipe.handle,
      metricId: recipe.metricId,
      variant: recipe.variant,
      dimensionId: recipe.dimensionId,
      paramCount: recipe.params.length,
      scopeVersion: recipe.scope.v,
    }).toEqual({
      handle: "m_synth_7f01a2b3",
      metricId: "successful-amount",
      variant: "channel-voucher-aware",
      dimensionId: "business-channel",
      paramCount: 3,
      scopeVersion: 1,
    });
  });

  it("validates VerifiedResult v1 payloads", () => {
    const parsed: unknown = JSON.parse(SAMPLE_RESULT_JSON);
    expect(isVerifiedResult(parsed)).toBe(true);
    const result = parsed as VerifiedResult;
    expect({
      v: result.v,
      sourceKind: result.sourceKind,
      metricId: result.metricId,
      rowCountTotal: result.rowCountTotal,
      truncated: result.truncated,
      complete: result.completeness.complete,
      fieldIds: result.fields.map((field) => field.id),
    }).toEqual({
      v: 1,
      sourceKind: "verified-metric",
      metricId: "successful-amount",
      rowCountTotal: 2,
      truncated: false,
      complete: true,
      fieldIds: ["business-channel", "successful-amount"],
    });
  });

  it("rejects malformed payloads and covers all catalog union types", () => {
    const allMetricIds: MetricId[] = [
      "volume",
      "successful-transactions",
      "successful-amount",
      "success-rate",
    ];
    const allUnits: MetricUnit[] = ["count", "currency", "ratio"];
    const allOwnerKinds: ResultReferenceOwnerKind[] = [
      "message",
      "pin",
      "brief",
      "finding",
      "refresh-run",
    ];
    const allErrorCodes: EvaluateMetricErrorCode[] = [
      "unknown-metric",
      "unsupported-dimension",
      "stale-generation",
      "definition-unavailable",
      "variant-required",
      "zero-denominator",
    ];
    const sampleDimension: MetricDimension = {
      id: "business-channel",
      labelFr: "Canal métier",
      kind: "business-channel",
    };
    const sampleMetric: BusinessMetric = {
      id: "success-rate",
      variant: "kpi-normalized",
      definitionFingerprint: "sha256:synth",
      labelFr: "Taux de succès",
      synonymsFr: ["taux de réussite"],
      unit: "ratio",
      population: "Toutes les transactions",
      denominator: "Volume total",
      exclusions: [],
      dimensions: [sampleDimension],
      nullRule: "exclude-null",
      zeroDenominatorRule: "unavailable",
    };
    const sampleProvenance: SnapshotProvenance = {
      v: 1,
      reportId: "rep_synth_01",
      specFingerprint: "sha256:synth",
      datasetId: "ds_synth_ops_01",
      datasetGeneration: "gen_synth_0001",
      period: {
        start: "2026-12-03",
        end: "2026-12-04",
        timezone: "Africa/Tunis",
      },
      capturedAt: 1796342400000,
    };

    expect({
      allMetricIdsValid: allMetricIds.every(isMetricId),
      unknownMetricRejected: isMetricId("unknown"),
      malformedScopeRejected: isOperationalScope({ v: 2 }),
      malformedRecipeRejected: isMetricRecipe({ handle: "m_bad" }),
      malformedResultRejected: isVerifiedResult({ v: 1, id: "x" }),
      unitsCount: allUnits.length,
      ownerKindsCount: allOwnerKinds.length,
      errorCodesCount: allErrorCodes.length,
      sampleMetricUnit: sampleMetric.unit,
      sampleProvenanceVersion: sampleProvenance.v,
    }).toEqual({
      allMetricIdsValid: true,
      unknownMetricRejected: false,
      malformedScopeRejected: false,
      malformedRecipeRejected: false,
      malformedResultRejected: false,
      unitsCount: 3,
      ownerKindsCount: 5,
      errorCodesCount: 6,
      sampleMetricUnit: "ratio",
      sampleProvenanceVersion: 1,
    });
  });

  it("rejects edge-case malformed scope, recipe, and result payloads", () => {
    const validScope = JSON.parse(SAMPLE_SCOPE_JSON) as OperationalScope;
    const validRecipe = JSON.parse(SAMPLE_RECIPE_JSON) as MetricRecipe;
    const validResult = JSON.parse(SAMPLE_RESULT_JSON) as VerifiedResult;

    const comparisonRule: ComparisonRule = "custom";
    const dimensionKind: MetricDimensionKind = "time";
    const nullRule: MetricNullRule = "separate-bucket";
    const zeroDenominatorRule: MetricZeroDenominatorRule = "not-applicable";
    const sourceKind: ResultSourceKind = "report-snapshot";
    const fieldRole: ResultFieldRole = "measure";
    const recipeParam: MetricRecipeParam = null;
    const cellValue: ResultCellValue = true;
    const row: ResultRow = { ok: cellValue };
    const period: OperationalPeriod = validScope.period;
    const comparison: OperationalComparison = { rule: comparisonRule };
    const filter: ScopeFilter = validScope.filters[0];
    const field: ResultField = validResult.fields[0];
    const completeness: ResultCompleteness = validResult.completeness;

    expect({
      invalidComparisonRule: isOperationalScope({
        ...validScope,
        comparison: { rule: "last-year" },
      }),
      invalidFilterOp: isOperationalScope({
        ...validScope,
        filters: [{ dimensionId: "business-channel", op: "equals", values: ["USSD"] }],
      }),
      unknownVariantKey: isOperationalScope({
        ...validScope,
        metricVariants: { "unknown-metric": "v1" },
      }),
      nonStringVariantValue: isOperationalScope({
        ...validScope,
        metricVariants: { volume: 123 },
      }),
      nonScalarRecipeParam: isMetricRecipe({
        ...validRecipe,
        params: [{ nested: true }],
      }),
      invalidResultSourceKind: isVerifiedResult({
        ...validResult,
        sourceKind: "ad-hoc",
      }),
      invalidFieldRole: isVerifiedResult({
        ...validResult,
        fields: [{ id: "x", labelFr: "X", unit: null, role: "metric" }],
      }),
      invalidFieldUnit: isVerifiedResult({
        ...validResult,
        fields: [{ id: "x", labelFr: "X", unit: "percent", role: "measure" }],
      }),
      nonScalarRowCell: isVerifiedResult({
        ...validResult,
        rows: [{ "business-channel": ["USSD"] }],
      }),
      typeWitnessesOk:
        dimensionKind === "time" &&
        nullRule === "separate-bucket" &&
        zeroDenominatorRule === "not-applicable" &&
        sourceKind === "report-snapshot" &&
        fieldRole === "measure" &&
        recipeParam === null &&
        row.ok === true &&
        period.timezone === "Africa/Tunis" &&
        comparison.rule === "custom" &&
        filter.op === "in" &&
        field.role === "dimension" &&
        completeness.complete === true,
    }).toEqual({
      invalidComparisonRule: false,
      invalidFilterOp: false,
      unknownVariantKey: false,
      nonStringVariantValue: false,
      nonScalarRecipeParam: false,
      invalidResultSourceKind: false,
      invalidFieldRole: false,
      invalidFieldUnit: false,
      nonScalarRowCell: false,
      typeWitnessesOk: true,
    });
  });

  it("resolves canonical runtime guards and declarations from built dist", () => {
    expectTypeOf<DistMetricId>().toEqualTypeOf<MetricId>();
    expectTypeOf<DistMetricUnit>().toEqualTypeOf<MetricUnit>();
    expectTypeOf<DistMetricDimensionKind>().toEqualTypeOf<MetricDimensionKind>();
    expectTypeOf<DistMetricNullRule>().toEqualTypeOf<MetricNullRule>();
    expectTypeOf<DistMetricZeroDenominatorRule>().toEqualTypeOf<MetricZeroDenominatorRule>();
    expectTypeOf<DistComparisonRule>().toEqualTypeOf<ComparisonRule>();
    expectTypeOf<DistResultSourceKind>().toEqualTypeOf<ResultSourceKind>();
    expectTypeOf<DistResultFieldRole>().toEqualTypeOf<ResultFieldRole>();
    expectTypeOf<DistResultReferenceOwnerKind>().toEqualTypeOf<ResultReferenceOwnerKind>();
    expectTypeOf<DistEvaluateMetricErrorCode>().toEqualTypeOf<EvaluateMetricErrorCode>();
    expectTypeOf<DistMetricRecipeParam>().toEqualTypeOf<MetricRecipeParam>();
    expectTypeOf<DistResultCellValue>().toEqualTypeOf<ResultCellValue>();
    expectTypeOf<DistResultRow>().toEqualTypeOf<ResultRow>();
    expectTypeOf<DistOperationalPeriod>().toEqualTypeOf<OperationalPeriod>();
    expectTypeOf<DistOperationalComparison>().toEqualTypeOf<OperationalComparison>();
    expectTypeOf<DistScopeFilter>().toEqualTypeOf<ScopeFilter>();
    expectTypeOf<DistOperationalScope>().toEqualTypeOf<OperationalScope>();
    expectTypeOf<DistMetricDimension>().toEqualTypeOf<MetricDimension>();
    expectTypeOf<DistBusinessMetric>().toEqualTypeOf<BusinessMetric>();
    expectTypeOf<DistMetricRecipe>().toEqualTypeOf<MetricRecipe>();
    expectTypeOf<DistResultField>().toEqualTypeOf<ResultField>();
    expectTypeOf<DistResultCompleteness>().toEqualTypeOf<ResultCompleteness>();
    expectTypeOf<DistVerifiedResult>().toEqualTypeOf<VerifiedResult>();
    expectTypeOf<DistSnapshotProvenance>().toEqualTypeOf<SnapshotProvenance>();

    expect({
      guardsExportedAsFunctions:
        typeof distIsMetricId === "function" &&
        typeof distIsOperationalScope === "function" &&
        typeof distIsMetricRecipe === "function" &&
        typeof distIsVerifiedResult === "function",
      validatesScope: distIsOperationalScope(JSON.parse(SAMPLE_SCOPE_JSON)),
      validatesRecipe: distIsMetricRecipe(JSON.parse(SAMPLE_RECIPE_JSON)),
      validatesResult: distIsVerifiedResult(JSON.parse(SAMPLE_RESULT_JSON)),
      rejectsUnknownMetric: distIsMetricId("not-a-metric"),
    }).toEqual({
      guardsExportedAsFunctions: true,
      validatesScope: true,
      validatesRecipe: true,
      validatesResult: true,
      rejectsUnknownMetric: false,
    });
  });
});
