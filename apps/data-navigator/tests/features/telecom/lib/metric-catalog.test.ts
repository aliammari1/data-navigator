import {
  getAnalysisResult,
  OperationsChatCapabilityError,
  registerTurnRecipes,
  type TauriCommandInvoker,
} from "@dn/ai-assistant/operations";
import { isMetricRecipe, type OperationalScope } from "@dn/analytics";
import { compileMetricCatalog } from "@dn/telecom/domain/metric-catalog";
import { computeSpecFingerprint, hashMapping } from "@dn/telecom/domain/spec-fingerprint";
import { DEFAULT_TELECOM_SPEC } from "@dn/telecom/domain/telecom-spec-default";
import type { ColumnMapping } from "@dn/telecom/domain/types";
import { describe, expect, it, vi } from "vitest";

const SAMPLE_MAPPING: ColumnMapping = {
  transactionId: "TRANSACTION_ID",
  transactionDate: "TRANSACTION_DATE",
  transactionTime: "",
  canal: "CHANNEL",
  serviceCode: "SERVICE_CLASS_ID",
  serviceName: "SERVICE_CLASS_NAME",
  transactionType: "",
  subscriberType: "",
  msisdn: "CUSTOMER_MSISDN",
  amount: "ORIGINAL_AMOUNT",
  status: "TRANSACTION_STATUS",
  errorCode: "",
  errorMessage: "",
  operator: "ACCOUNT_NAME",
  region: "EXTRA_INFO1",
  processingTimeMs: "",
  previousBalance: "",
  newBalance: "",
  totalAmount: "",
  retryCount: "",
};

function makeScope(overrides: Partial<OperationalScope> = {}): OperationalScope {
  return {
    v: 1,
    datasetId: "ds_telecom_1",
    datasetGeneration: "gen_001",
    period: {
      start: "2026-04-01",
      end: "2026-04-08",
      timezone: "Africa/Tunis",
    },
    comparison: { rule: "none" },
    population: "all-transactions",
    filters: [],
    specFingerprint: computeSpecFingerprint(DEFAULT_TELECOM_SPEC),
    ...overrides,
  };
}

describe("computeSpecFingerprint & hashMapping", () => {
  it("produces the same deterministic SHA-256 hex digest regardless of object key order", () => {
    const a = { z: 1, nested: { b: "x", a: [1, 2] }, a: true };
    const b = { a: true, nested: { a: [1, 2], b: "x" }, z: 1 };

    const fpA = computeSpecFingerprint(a);
    const fpB = computeSpecFingerprint(b);

    expect(fpA).toMatch(/^[0-9a-f]{64}$/);
    expect(fpA).toBe(fpB);
    expect(hashMapping(a)).toBe(hashMapping(b));
  });

  it("ignores editable version metadata and display labels while detecting rule changes", () => {
    const baseFp = computeSpecFingerprint(DEFAULT_TELECOM_SPEC);

    const relabeled = structuredClone(DEFAULT_TELECOM_SPEC);
    relabeled.version = "4.5-custom";
    relabeled.specDate = "2026-12-01";
    relabeled.categories.billPayment.label = "Paiement de Factures (Renommé)";
    relabeled.categories.voucherForRechargeManagement.overviewLabel = "Vouchers (Libellé)";
    relabeled.categories.billPayment.channels[0].name = "IZIPAY RENAMED";

    expect(computeSpecFingerprint(relabeled)).toBe(baseFp);

    const ruleChangedStatus = structuredClone(DEFAULT_TELECOM_SPEC);
    ruleChangedStatus.dailyReport.statuses.success.push("PST_NEW");
    expect(computeSpecFingerprint(ruleChangedStatus)).not.toBe(baseFp);

    const ruleChangedBrand = structuredClone(DEFAULT_TELECOM_SPEC);
    ruleChangedBrand.categories.billPayment.channels[0].brandD = [39, 99];
    expect(computeSpecFingerprint(ruleChangedBrand)).not.toBe(baseFp);
  });

  it("changes hashMapping when column or status mapping changes", () => {
    const h1 = hashMapping(SAMPLE_MAPPING);
    const h2 = hashMapping({ ...SAMPLE_MAPPING, amount: "NET_CREDIT_AMOUNT" });
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).not.toBe(h2);
  });
});

describe("compileMetricCatalog", () => {
  it("compiles all 4 initial metrics with distinct kpi-normalized and channel-voucher-aware variants and no default variant when unset", () => {
    const scope = makeScope();
    const { metrics, recipes } = compileMetricCatalog({
      tableName: "telecom_tx",
      scope,
      mapping: SAMPLE_MAPPING,
    });

    const metricIds = new Set(metrics.map((m) => m.id));
    expect(metricIds).toEqual(
      new Set(["volume", "successful-transactions", "successful-amount", "success-rate"]),
    );

    const amountVariants = metrics
      .filter((m) => m.id === "successful-amount")
      .map((m) => m.variant)
      .sort();
    expect(amountVariants).toEqual(["channel-voucher-aware", "kpi-normalized"]);

    const successTxVariants = metrics
      .filter((m) => m.id === "successful-transactions")
      .map((m) => m.variant)
      .sort();
    expect(successTxVariants).toEqual(["channel-voucher-aware", "kpi-normalized"]);

    // Both candidate aggregate recipes are emitted so Rust returns `variant-required`.
    const amountTotalRecipes = recipes.filter(
      (r) => r.metricId === "successful-amount" && r.dimensionId === null,
    );
    expect(amountTotalRecipes.map((r) => r.variant).sort()).toEqual([
      "channel-voucher-aware",
      "kpi-normalized",
    ]);

    const kpiRecipe = amountTotalRecipes.find((r) => r.variant === "kpi-normalized");
    const voucherRecipe = amountTotalRecipes.find((r) => r.variant === "channel-voucher-aware");
    expect(kpiRecipe?.sql).toContain("_status = 'SUCCESS'");
    expect(voucherRecipe?.sql).toContain("Voucher For Payment");
    expect(voucherRecipe?.sql).toContain("IN (98, 99)");
    expect(kpiRecipe?.sql).not.toBe(voucherRecipe?.sql);

    // Every emitted recipe conforms to the portable MetricRecipe contract.
    expect(recipes.every((r) => isMetricRecipe(r))).toBe(true);
  });

  it("narrows to the explicitly selected variant when scope.metricVariants is set", () => {
    const scope = makeScope({
      metricVariants: {
        "successful-amount": "channel-voucher-aware",
        "successful-transactions": "kpi-normalized",
      },
    });
    const { metrics, recipes } = compileMetricCatalog({
      tableName: "telecom_tx",
      scope,
      mapping: SAMPLE_MAPPING,
    });

    expect(metrics.filter((m) => m.id === "successful-amount").map((m) => m.variant)).toEqual([
      "channel-voucher-aware",
    ]);
    expect(metrics.filter((m) => m.id === "successful-transactions").map((m) => m.variant)).toEqual(
      ["kpi-normalized"],
    );
    expect(
      recipes
        .filter((r) => r.metricId === "successful-amount" && r.dimensionId === null)
        .map((r) => r.variant),
    ).toEqual(["channel-voucher-aware"]);
  });

  it("enforces synonym boundary: never includes 'revenu' or 'chiffre d’affaires' in successful-amount", () => {
    const { metrics } = compileMetricCatalog({
      tableName: "telecom_tx",
      scope: makeScope(),
      mapping: SAMPLE_MAPPING,
    });

    const amountMetrics = metrics.filter((m) => m.id === "successful-amount");
    expect(amountMetrics.length).toBeGreaterThan(0);

    for (const metric of amountMetrics) {
      const text = [metric.labelFr, ...metric.synonymsFr].join(" ").toLowerCase();
      expect(text).not.toContain("revenu");
      expect(text).not.toContain("chiffre d’affaires");
      expect(text).not.toContain("chiffre d'affaires");
      expect(metric.currencyCode).toBe("TND");
      expect(metric.nullRule).toBe("exclude-null");
    }
  });

  it("encodes zeroDenominatorRule, dimensions, and parameterized single-statement SELECT SQL without interpolation", () => {
    const scope = makeScope({
      filters: [{ dimensionId: "region", op: "in", values: ["Tunis", "Sfax"] }],
    });
    const { metrics, recipes } = compileMetricCatalog({
      tableName: "telecom_tx",
      scope,
      mapping: SAMPLE_MAPPING,
      currencyCode: "TND",
    });

    const successRate = metrics.find((m) => m.id === "success-rate");
    expect(successRate?.zeroDenominatorRule).toBe("unavailable");
    expect(successRate?.dimensions.map((d) => `${d.id}:${d.kind}`)).toEqual([
      "business_channel:business-channel",
      "status:raw-column",
      "operator:raw-column",
      "region:raw-column",
      "day:time",
      "hour:time",
    ]);

    const rateRecipe = recipes.find(
      (r) => r.metricId === "success-rate" && r.dimensionId === "business_channel",
    );
    expect(rateRecipe).toBeDefined();
    expect(rateRecipe?.sql).toMatch(/^WITH base AS \(/);
    expect(rateRecipe?.sql).not.toContain(";");
    expect(rateRecipe?.sql).toContain("NULLIF(COUNT(*), 0)");
    // Period dates and filter values must be bound via $1..$4, never interpolated.
    expect(rateRecipe?.sql).toContain("$1");
    expect(rateRecipe?.sql).toContain("$2");
    expect(rateRecipe?.sql).toContain("$3");
    expect(rateRecipe?.sql).toContain("$4");
    expect(rateRecipe?.sql).not.toContain("2026-04-01");
    expect(rateRecipe?.sql).not.toContain("2026-04-08");
    expect(rateRecipe?.sql).not.toContain("Tunis");
    expect(rateRecipe?.sql).not.toContain("Sfax");
    expect(rateRecipe?.params).toEqual(["2026-04-01", "2026-04-08", "Tunis", "Sfax"]);
  });
});

describe("operations-chat-client", () => {
  it("throws OperationsChatCapabilityError outside Tauri runtime", async () => {
    const scope = makeScope();
    await expect(
      registerTurnRecipes({
        v: 1,
        conversationId: "conv-1",
        turnId: "turn-1",
        scopeRevision: 1,
        scope,
        recipes: [],
      }),
    ).rejects.toMatchObject({
      name: "OperationsChatCapabilityError",
      code: "E_CAPABILITY_UNAVAILABLE",
    });

    await expect(getAnalysisResult({ resultId: "res-1" })).rejects.toBeInstanceOf(
      OperationsChatCapabilityError,
    );
  });

  it("forwards typed payloads to moudir_register_turn_recipes and analysis_result_get via injected invoker", async () => {
    const invoker = vi.fn<TauriCommandInvoker>();
    invoker.mockResolvedValueOnce({ handles: ["m_abc12345"] });

    const scope = makeScope();
    const regOut = await registerTurnRecipes(
      {
        v: 1,
        conversationId: "conv-1",
        turnId: "turn-1",
        scopeRevision: 1,
        scope,
        recipes: [],
      },
      invoker,
    );

    expect(regOut).toEqual({ v: 1, handles: ["m_abc12345"] });
    expect(invoker).toHaveBeenCalledWith("moudir_register_turn_recipes", {
      input: expect.objectContaining({ conversationId: "conv-1", turnId: "turn-1" }),
    });

    const mockResult = { v: 1, id: "res-1" };
    invoker.mockResolvedValueOnce(mockResult);
    const fetched = await getAnalysisResult(
      { resultId: "res-1", page: { offset: 0, size: 25 } },
      invoker,
    );
    expect(fetched).toEqual(mockResult);
    expect(invoker).toHaveBeenCalledWith("analysis_result_get", {
      input: { resultId: "res-1", page: { offset: 0, size: 25 } },
    });
  });
});
