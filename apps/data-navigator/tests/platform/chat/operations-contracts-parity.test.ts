import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AnalysisResultGetInput,
  EvaluateMetricInput,
  EvaluateMetricOutput,
  ListMetricsOutput,
  RegisterTurnRecipesInput,
  RegisterTurnRecipesOutput,
} from "@dn/ai-assistant";
import {
  isMetricId,
  isMetricRecipe,
  isOperationalScope,
  isVerifiedResult,
  type MetricRecipe,
  type OperationalScope,
  type VerifiedResult,
} from "@dn/analytics";
import { describe, expect, it } from "vitest";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/operations-chat",
);

function loadFixture(filename: string): unknown {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, filename), "utf8"));
}

describe("operations-chat JSON parity fixtures", () => {
  it("parses and validates all five v1 JSON parity fixtures against @dn/analytics and @dn/ai-assistant contracts", () => {
    const scopeRaw = loadFixture("operational-scope.v1.json");
    const recipeRaw = loadFixture("metric-recipe.v1.json");
    const resultRaw = loadFixture("verified-result.v1.json");
    const listMetricsRaw = loadFixture("list-metrics-output.v1.json") as ListMetricsOutput;
    const evaluateMetricRaw = loadFixture("evaluate-metric-output.v1.json") as EvaluateMetricOutput;

    const scope = scopeRaw as OperationalScope;
    const recipe = recipeRaw as MetricRecipe;
    const result = resultRaw as VerifiedResult;

    const registerInput: RegisterTurnRecipesInput = {
      v: 1,
      conversationId: "conv_synth_01",
      turnId: "turn_synth_01",
      scopeRevision: 1,
      scope,
      recipes: [recipe],
    };
    const registerOutput: RegisterTurnRecipesOutput = {
      v: 1,
      handles: [recipe.handle],
    };
    const getInput: AnalysisResultGetInput = {
      resultId: result.id,
      page: { offset: 0, size: 50 },
    };
    const evalInput: EvaluateMetricInput = {
      metric: recipe.handle,
      dimension: "business-channel",
      compare: true,
      sort: "desc",
      limit: 10,
    };

    expect({
      scopeValid: isOperationalScope(scopeRaw),
      recipeValid: isMetricRecipe(recipeRaw),
      resultValid: isVerifiedResult(resultRaw),
      listVersion: listMetricsRaw.v,
      listScopeValid: isOperationalScope(listMetricsRaw.scope),
      listMetricsValid: listMetricsRaw.metrics.every((entry) => isMetricId(entry.metricId)),
      evaluateVersion: evaluateMetricRaw.v,
      evaluateResultIdMatches: evaluateMetricRaw.resultId === result.id,
      registerHandleMatches: registerOutput.handles[0] === evalInput.metric,
      registerRecipeCount: registerInput.recipes.length,
      getInputResultIdMatches: getInput.resultId === result.id,
    }).toEqual({
      scopeValid: true,
      recipeValid: true,
      resultValid: true,
      listVersion: 1,
      listScopeValid: true,
      listMetricsValid: true,
      evaluateVersion: 1,
      evaluateResultIdMatches: true,
      registerHandleMatches: true,
      registerRecipeCount: 1,
      getInputResultIdMatches: true,
    });
  });
});
