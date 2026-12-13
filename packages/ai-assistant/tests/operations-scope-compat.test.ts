import {
  type BusinessMetric as AnalyticsBusinessMetric,
  type ComparisonRule as AnalyticsComparisonRule,
  type EvaluateMetricErrorCode as AnalyticsEvaluateMetricErrorCode,
  type MetricDimension as AnalyticsMetricDimension,
  type MetricDimensionKind as AnalyticsMetricDimensionKind,
  type MetricId as AnalyticsMetricId,
  type MetricNullRule as AnalyticsMetricNullRule,
  type MetricRecipe as AnalyticsMetricRecipe,
  type MetricRecipeParam as AnalyticsMetricRecipeParam,
  type MetricUnit as AnalyticsMetricUnit,
  type MetricZeroDenominatorRule as AnalyticsMetricZeroDenominatorRule,
  type OperationalComparison as AnalyticsOperationalComparison,
  type OperationalPeriod as AnalyticsOperationalPeriod,
  type OperationalScope as AnalyticsOperationalScope,
  type ResultCellValue as AnalyticsResultCellValue,
  type ResultCompleteness as AnalyticsResultCompleteness,
  type ResultField as AnalyticsResultField,
  type ResultFieldRole as AnalyticsResultFieldRole,
  type ResultReferenceOwnerKind as AnalyticsResultReferenceOwnerKind,
  type ResultRow as AnalyticsResultRow,
  type ResultSourceKind as AnalyticsResultSourceKind,
  type ScopeFilter as AnalyticsScopeFilter,
  type SnapshotProvenance as AnalyticsSnapshotProvenance,
  type VerifiedResult as AnalyticsVerifiedResult,
  isMetricId,
  isMetricRecipe,
  isOperationalScope,
  isVerifiedResult,
} from "@dn/analytics";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type BusinessMetric as DistBusinessMetric,
  type ChatScopeState as DistChatScopeState,
  type ComparisonRule as DistComparisonRule,
  type EvaluateMetricErrorCode as DistEvaluateMetricErrorCode,
  type InvestigationRecord as DistInvestigationRecord,
  type MetricDimension as DistMetricDimension,
  type MetricDimensionKind as DistMetricDimensionKind,
  type MetricId as DistMetricId,
  type MetricNullRule as DistMetricNullRule,
  type MetricRecipe as DistMetricRecipe,
  type MetricRecipeParam as DistMetricRecipeParam,
  type MetricUnit as DistMetricUnit,
  type MetricZeroDenominatorRule as DistMetricZeroDenominatorRule,
  MoudirAssistant as DistMoudirAssistant,
  type OperationalComparison as DistOperationalComparison,
  type OperationalPeriod as DistOperationalPeriod,
  type OperationalScope as DistOperationalScope,
  type OperationsBrief as DistOperationsBrief,
  type RefreshRun as DistRefreshRun,
  type RegisterTurnRecipesInput as DistRegisterTurnRecipesInput,
  type ResultCellValue as DistResultCellValue,
  type ResultCompleteness as DistResultCompleteness,
  type ResultField as DistResultField,
  type ResultFieldRole as DistResultFieldRole,
  type ResultReferenceOwnerKind as DistResultReferenceOwnerKind,
  type ResultRow as DistResultRow,
  type ResultSourceKind as DistResultSourceKind,
  type SavedAnalysis as DistSavedAnalysis,
  type ScopeFilter as DistScopeFilter,
  type SnapshotProvenance as DistSnapshotProvenance,
  type VerifiedResult as DistVerifiedResult,
  buildMoudirSystemPrompt as distBuildMoudirSystemPrompt,
  parseThinking as distParseThinking,
} from "../dist/index.js";
import type {
  AnalysisResultGetInput,
  AnalysisResultPage,
  BusinessMetric,
  ChartArtifactSourceKind,
  ChartPresentation,
  ChartSelection,
  ChartSelectionAction,
  ChatScopeState,
  ChatScopeStatus,
  ComparisonRule,
  EvaluateMetricError,
  EvaluateMetricErrorCode,
  EvaluateMetricInput,
  EvaluateMetricOutput,
  EvaluateMetricVariantCandidate,
  InvestigationRecord,
  ListMetricsEntry,
  ListMetricsOutput,
  MetricDefinitionSummary,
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
  OperationsBrief,
  RefreshRun,
  RegisterTurnRecipesInput,
  RegisterTurnRecipesOutput,
  ResultCellValue,
  ResultCompleteness,
  ResultField,
  ResultFieldRole,
  ResultReferenceOwnerKind,
  ResultRow,
  ResultSourceKind,
  SavedAnalysis,
  ScopeFilter,
  SnapshotProvenance,
  VerifiedResult,
} from "../src/index.js";

const SAMPLE_SCOPE: OperationalScope = {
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
};

const SAMPLE_RECIPE: MetricRecipe = {
  handle: "m_synth_7f01a2b3",
  metricId: "successful-amount",
  variant: "channel-voucher-aware",
  definitionFingerprint: "sha256:1111111111111111111111111111111111111111111111111111111111111111",
  dimensionId: "business-channel",
  sql: "SELECT business_channel, SUM(amount_tnd) FROM dataset_view GROUP BY business_channel",
  params: ["2026-12-03", "2026-12-04"],
  scope: SAMPLE_SCOPE,
};

const SAMPLE_RESULT: VerifiedResult = {
  v: 1,
  id: "01950000-0000-7000-8000-000000000001",
  sourceKind: "verified-metric",
  metricId: "successful-amount",
  metricVariant: "channel-voucher-aware",
  definitionFingerprint: "sha256:1111111111111111111111111111111111111111111111111111111111111111",
  dimensionId: "business-channel",
  scope: SAMPLE_SCOPE,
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
  rows: [{ "business-channel": "USSD", "successful-amount": 1200.5 }],
  rowCountTotal: 1,
  truncated: false,
  completeness: { complete: true },
  queryText: SAMPLE_RECIPE.sql,
  createdAt: 1796342400000,
};

describe("operations-scope compatibility reexports", () => {
  it("preserves exact type identity between @dn/ai-assistant reexports and @dn/analytics canonical contracts", () => {
    expectTypeOf<MetricId>().toEqualTypeOf<AnalyticsMetricId>();
    expectTypeOf<MetricUnit>().toEqualTypeOf<AnalyticsMetricUnit>();
    expectTypeOf<MetricDimensionKind>().toEqualTypeOf<AnalyticsMetricDimensionKind>();
    expectTypeOf<MetricNullRule>().toEqualTypeOf<AnalyticsMetricNullRule>();
    expectTypeOf<MetricZeroDenominatorRule>().toEqualTypeOf<AnalyticsMetricZeroDenominatorRule>();
    expectTypeOf<ComparisonRule>().toEqualTypeOf<AnalyticsComparisonRule>();
    expectTypeOf<ResultSourceKind>().toEqualTypeOf<AnalyticsResultSourceKind>();
    expectTypeOf<ResultFieldRole>().toEqualTypeOf<AnalyticsResultFieldRole>();
    expectTypeOf<ResultReferenceOwnerKind>().toEqualTypeOf<AnalyticsResultReferenceOwnerKind>();
    expectTypeOf<EvaluateMetricErrorCode>().toEqualTypeOf<AnalyticsEvaluateMetricErrorCode>();
    expectTypeOf<MetricRecipeParam>().toEqualTypeOf<AnalyticsMetricRecipeParam>();
    expectTypeOf<ResultCellValue>().toEqualTypeOf<AnalyticsResultCellValue>();
    expectTypeOf<ResultRow>().toEqualTypeOf<AnalyticsResultRow>();
    expectTypeOf<OperationalPeriod>().toEqualTypeOf<AnalyticsOperationalPeriod>();
    expectTypeOf<OperationalComparison>().toEqualTypeOf<AnalyticsOperationalComparison>();
    expectTypeOf<ScopeFilter>().toEqualTypeOf<AnalyticsScopeFilter>();
    expectTypeOf<OperationalScope>().toEqualTypeOf<AnalyticsOperationalScope>();
    expectTypeOf<MetricDimension>().toEqualTypeOf<AnalyticsMetricDimension>();
    expectTypeOf<BusinessMetric>().toEqualTypeOf<AnalyticsBusinessMetric>();
    expectTypeOf<MetricRecipe>().toEqualTypeOf<AnalyticsMetricRecipe>();
    expectTypeOf<ResultField>().toEqualTypeOf<AnalyticsResultField>();
    expectTypeOf<ResultCompleteness>().toEqualTypeOf<AnalyticsResultCompleteness>();
    expectTypeOf<VerifiedResult>().toEqualTypeOf<AnalyticsVerifiedResult>();
    expectTypeOf<SnapshotProvenance>().toEqualTypeOf<AnalyticsSnapshotProvenance>();

    expect({
      metricIdValid: isMetricId(SAMPLE_RECIPE.metricId),
      scopeValid: isOperationalScope(SAMPLE_SCOPE),
      recipeValid: isMetricRecipe(SAMPLE_RECIPE),
      resultValid: isVerifiedResult(SAMPLE_RESULT),
    }).toEqual({
      metricIdValid: true,
      scopeValid: true,
      recipeValid: true,
      resultValid: true,
    });
  });

  it("retains assistant-only and workflow contracts composed with canonical analytics types", () => {
    const registerInput: RegisterTurnRecipesInput = {
      v: 1,
      conversationId: "conv_synth_01",
      turnId: "turn_synth_01",
      scopeRevision: 1,
      scope: SAMPLE_SCOPE,
      recipes: [SAMPLE_RECIPE],
    };
    const registerOutput: RegisterTurnRecipesOutput = {
      v: 1,
      handles: [SAMPLE_RECIPE.handle],
    };
    const page: AnalysisResultPage = { offset: 0, size: 50 };
    const getInput: AnalysisResultGetInput = { resultId: SAMPLE_RESULT.id, page };
    const listEntry: ListMetricsEntry = {
      handle: SAMPLE_RECIPE.handle,
      metricId: SAMPLE_RECIPE.metricId,
      variant: SAMPLE_RECIPE.variant,
      labelFr: "Montant réussi",
      unit: "currency",
      currencyCode: "TND",
      dimensions: [{ id: "business-channel", labelFr: "Canal métier", kind: "business-channel" }],
    };
    const listOutput: ListMetricsOutput = { v: 1, scope: SAMPLE_SCOPE, metrics: [listEntry] };
    const evalInput: EvaluateMetricInput = { metric: SAMPLE_RECIPE.handle, limit: 10 };
    const definition: MetricDefinitionSummary = {
      labelFr: "Montant réussi",
      population: SAMPLE_SCOPE.population,
      exclusions: [],
    };
    const candidate: EvaluateMetricVariantCandidate = {
      variant: "channel-voucher-aware",
      labelFr: "Canal métier",
      definitionFr: "Somme des montants réussis",
    };
    const evalError: EvaluateMetricError = {
      code: "variant-required",
      messageFr: "Variante requise",
      candidates: [candidate],
    };
    const evalOutput: EvaluateMetricOutput = {
      v: 1,
      resultId: SAMPLE_RESULT.id,
      fields: SAMPLE_RESULT.fields,
      rows: SAMPLE_RESULT.rows,
      rowCountTotal: SAMPLE_RESULT.rowCountTotal,
      truncated: SAMPLE_RESULT.truncated,
      completeness: SAMPLE_RESULT.completeness,
      definition,
    };
    const chartSource: ChartArtifactSourceKind = "verified-result";
    const presentation: ChartPresentation = { chartType: "bar", sort: "desc" };
    const selectionAction: ChartSelectionAction = "comparer";
    const selection: ChartSelection = {
      resultId: SAMPLE_RESULT.id,
      fieldId: "business-channel",
      value: "USSD",
      action: selectionAction,
    };
    const scopeStatus: ChatScopeStatus = "ready";
    const scopeState: ChatScopeState = { revision: 1, scope: SAMPLE_SCOPE, status: scopeStatus };
    const investigation: InvestigationRecord = {
      v: 1,
      id: "inv_synth_01",
      conversationId: "conv_synth_01",
      objectiveFr: "Analyser la baisse USSD",
      scope: SAMPLE_SCOPE,
      status: "ouverte",
      findings: [],
      createdAt: 1796342400000,
      updatedAt: 1796342400000,
    };
    const brief: OperationsBrief = {
      v: 1,
      id: "brief_synth_01",
      titleFr: "Passation synthétique",
      sourceConversationId: "conv_synth_01",
      revision: 1,
      sections: { situation: "RAS", impact: "Faible", faitsVerifies: [], pointsOuverts: [] },
      actions: [],
      createdAt: 1796342400000,
      updatedAt: 1796342400000,
    };
    const savedAnalysis: SavedAnalysis = {
      v: 1,
      id: "saved_synth_01",
      titleFr: "Suivi quotidien",
      sourceFamilyId: "fam_synth_01",
      metricRequests: [{ metricId: "successful-amount", variant: "channel-voucher-aware" }],
      periodRule: { kind: "rolling", days: 7, timezone: "Africa/Tunis" },
      definitionFingerprint: SAMPLE_RECIPE.definitionFingerprint,
      baselineResultIds: [SAMPLE_RESULT.id],
      refreshEnabled: true,
      lastRunId: null,
      createdAt: 1796342400000,
    };
    const refreshRun: RefreshRun = {
      v: 1,
      id: "run_synth_01",
      savedAnalysisId: savedAnalysis.id,
      targetGeneration: SAMPLE_SCOPE.datasetGeneration,
      definitionFingerprint: SAMPLE_RECIPE.definitionFingerprint,
      status: "termine",
      resultIds: [SAMPLE_RESULT.id],
      startedAt: 1796342400000,
      finishedAt: 1796342401000,
    };

    expect({
      registerHandle: registerOutput.handles[0],
      registerScopeValid: isOperationalScope(registerInput.scope),
      getInputResultId: getInput.resultId,
      listMetricsCount: listOutput.metrics.length,
      evalInputMetric: evalInput.metric,
      evalErrorCode: evalError.code,
      evalOutputResultId: evalOutput.resultId,
      chartSource,
      presentationChartType: presentation.chartType,
      selectionAction: selection.action,
      scopeStateStatus: scopeState.status,
      investigationStatus: investigation.status,
      briefRevision: brief.revision,
      savedAnalysisMetricId: savedAnalysis.metricRequests[0].metricId,
      refreshRunStatus: refreshRun.status,
    }).toEqual({
      registerHandle: SAMPLE_RECIPE.handle,
      registerScopeValid: true,
      getInputResultId: SAMPLE_RESULT.id,
      listMetricsCount: 1,
      evalInputMetric: SAMPLE_RECIPE.handle,
      evalErrorCode: "variant-required",
      evalOutputResultId: SAMPLE_RESULT.id,
      chartSource: "verified-result",
      presentationChartType: "bar",
      selectionAction: "comparer",
      scopeStateStatus: "ready",
      investigationStatus: "ouverte",
      briefRevision: 1,
      savedAnalysisMetricId: "successful-amount",
      refreshRunStatus: "termine",
    });
  });

  it("resolves built dist exports and preserves canonical type identity through dist/index.d.ts", () => {
    expectTypeOf<DistMetricId>().toEqualTypeOf<AnalyticsMetricId>();
    expectTypeOf<DistMetricUnit>().toEqualTypeOf<AnalyticsMetricUnit>();
    expectTypeOf<DistMetricDimensionKind>().toEqualTypeOf<AnalyticsMetricDimensionKind>();
    expectTypeOf<DistMetricNullRule>().toEqualTypeOf<AnalyticsMetricNullRule>();
    expectTypeOf<DistMetricZeroDenominatorRule>().toEqualTypeOf<AnalyticsMetricZeroDenominatorRule>();
    expectTypeOf<DistComparisonRule>().toEqualTypeOf<AnalyticsComparisonRule>();
    expectTypeOf<DistResultSourceKind>().toEqualTypeOf<AnalyticsResultSourceKind>();
    expectTypeOf<DistResultFieldRole>().toEqualTypeOf<AnalyticsResultFieldRole>();
    expectTypeOf<DistResultReferenceOwnerKind>().toEqualTypeOf<AnalyticsResultReferenceOwnerKind>();
    expectTypeOf<DistEvaluateMetricErrorCode>().toEqualTypeOf<AnalyticsEvaluateMetricErrorCode>();
    expectTypeOf<DistMetricRecipeParam>().toEqualTypeOf<AnalyticsMetricRecipeParam>();
    expectTypeOf<DistResultCellValue>().toEqualTypeOf<AnalyticsResultCellValue>();
    expectTypeOf<DistResultRow>().toEqualTypeOf<AnalyticsResultRow>();
    expectTypeOf<DistOperationalPeriod>().toEqualTypeOf<AnalyticsOperationalPeriod>();
    expectTypeOf<DistOperationalComparison>().toEqualTypeOf<AnalyticsOperationalComparison>();
    expectTypeOf<DistScopeFilter>().toEqualTypeOf<AnalyticsScopeFilter>();
    expectTypeOf<DistOperationalScope>().toEqualTypeOf<AnalyticsOperationalScope>();
    expectTypeOf<DistMetricDimension>().toEqualTypeOf<AnalyticsMetricDimension>();
    expectTypeOf<DistBusinessMetric>().toEqualTypeOf<AnalyticsBusinessMetric>();
    expectTypeOf<DistMetricRecipe>().toEqualTypeOf<AnalyticsMetricRecipe>();
    expectTypeOf<DistResultField>().toEqualTypeOf<AnalyticsResultField>();
    expectTypeOf<DistResultCompleteness>().toEqualTypeOf<AnalyticsResultCompleteness>();
    expectTypeOf<DistVerifiedResult>().toEqualTypeOf<AnalyticsVerifiedResult>();
    expectTypeOf<DistSnapshotProvenance>().toEqualTypeOf<AnalyticsSnapshotProvenance>();
    expectTypeOf<DistRegisterTurnRecipesInput>().toEqualTypeOf<RegisterTurnRecipesInput>();
    expectTypeOf<DistChatScopeState>().toEqualTypeOf<ChatScopeState>();
    expectTypeOf<DistInvestigationRecord>().toEqualTypeOf<InvestigationRecord>();
    expectTypeOf<DistOperationsBrief>().toEqualTypeOf<OperationsBrief>();
    expectTypeOf<DistSavedAnalysis>().toEqualTypeOf<SavedAnalysis>();
    expectTypeOf<DistRefreshRun>().toEqualTypeOf<RefreshRun>();

    expect({
      buildMoudirSystemPrompt: typeof distBuildMoudirSystemPrompt,
      parseThinking: typeof distParseThinking,
      MoudirAssistant: typeof DistMoudirAssistant,
    }).toEqual({
      buildMoudirSystemPrompt: "function",
      parseThinking: "function",
      MoudirAssistant: "function",
    });
  });
});
