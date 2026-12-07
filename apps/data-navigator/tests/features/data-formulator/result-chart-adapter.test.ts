import type { VerifiedResult } from "@dn/ai-assistant";
import { buildChartDataFromVerifiedResult, getChartSourceBadge } from "@dn/visualization";
import { describe, expect, test } from "vitest";

function makeVerifiedResult(overrides: Partial<VerifiedResult> = {}): VerifiedResult {
  return {
    v: 1,
    id: "res-synth-001",
    sourceKind: "verified-metric",
    metricId: "successful-amount",
    metricVariant: "standard",
    definitionFingerprint: "sha256:synthetic-def-001",
    dimensionId: "business_channel",
    scope: {
      v: 1,
      datasetId: "ds-synth-001",
      datasetGeneration: "gen-1",
      period: {
        start: "2026-01-01",
        end: "2026-02-01",
        timezone: "Africa/Tunis",
      },
      comparison: { rule: "none" },
      population: "Toutes transactions",
      filters: [],
      specFingerprint: "sha256:synthetic-spec-001",
    },
    fields: [
      { id: "channel", labelFr: "Canal", unit: null, role: "dimension" },
      {
        id: "amount_tnd",
        labelFr: "Montant Réussi",
        unit: "currency",
        role: "measure",
        currencyCode: "TND",
      },
      {
        id: "amount_prev_tnd",
        labelFr: "Montant Précédent",
        unit: "currency",
        role: "measure",
        currencyCode: "TND",
      },
      { id: "tx_count", labelFr: "Nombre de Transactions", unit: "count", role: "measure" },
    ],
    rows: [
      { channel: "Canal Alpha", amount_tnd: 1250.75, amount_prev_tnd: 1100.25, tx_count: 42 },
      { channel: "Canal Beta", amount_tnd: 3420.5, amount_prev_tnd: 2980.0, tx_count: 115 },
      { channel: "Canal Gamma", amount_tnd: 890.125, amount_prev_tnd: 910.5, tx_count: 29 },
    ],
    rowCountTotal: 3,
    truncated: false,
    completeness: { complete: true },
    queryText: "SELECT channel, SUM(amount) AS amount_tnd FROM synth_tx GROUP BY channel",
    createdAt: 1767225600000,
    ...overrides,
  };
}

describe("result-chart-adapter", () => {
  test("preserves exact numerical parity between VerifiedResult rows and chart rows", () => {
    const verified = makeVerifiedResult();
    const out = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd", "amount_prev_tnd"],
      presentation: { chartType: "bar", title: "Montant par Canal" },
    });

    expect(out).toEqual({
      ok: true,
      xField: verified.fields[0],
      yFields: [verified.fields[1], verified.fields[2]],
      rows: verified.rows,
      title: "Montant par Canal",
      chartType: "bar",
      truncated: false,
      rowCountTotal: 3,
      completeness: { complete: true },
    });
    if (out.ok) {
      expect(out.rows).not.toBe(verified.rows);
      expect(out.rows[0]).not.toBe(verified.rows[0]);
    }
  });

  test("applies in-memory sort and limit on non-truncated results without mutating input", () => {
    const verified = makeVerifiedResult({
      rows: [
        { channel: "Canal Alpha", amount_tnd: 1250.75, amount_prev_tnd: 1100.25, tx_count: 42 },
        { channel: "Canal Null", amount_tnd: null, amount_prev_tnd: 0, tx_count: 0 },
        { channel: "Canal Beta", amount_tnd: 3420.5, amount_prev_tnd: 2980.0, tx_count: 115 },
        { channel: "Canal Gamma", amount_tnd: 890.125, amount_prev_tnd: 910.5, tx_count: 29 },
      ],
      rowCountTotal: 4,
    });
    const originalOrder = verified.rows.map((row) => row.channel);

    const descTop2 = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd"],
      presentation: { chartType: "horizontal-bar", sort: "desc", limit: 2 },
    });
    const ascAll = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd"],
      presentation: { sort: "asc" },
    });

    expect(descTop2.ok && descTop2.rows.map((row) => [row.channel, row.amount_tnd])).toEqual([
      ["Canal Beta", 3420.5],
      ["Canal Alpha", 1250.75],
    ]);
    expect(ascAll.ok && ascAll.rows.map((row) => row.channel)).toEqual([
      "Canal Gamma",
      "Canal Alpha",
      "Canal Beta",
      "Canal Null",
    ]);
    expect(verified.rows.map((row) => row.channel)).toEqual(originalOrder);
  });

  test("rejects mixed units across yFieldIds", () => {
    const verified = makeVerifiedResult();
    const mixedUnits = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd", "tx_count"],
    });

    expect(mixedUnits).toEqual({
      ok: false,
      code: "mixed-units",
      messageFr: expect.stringContaining("unités différentes"),
    });

    const mixedCurrencies = buildChartDataFromVerifiedResult(
      makeVerifiedResult({
        fields: [
          { id: "channel", labelFr: "Canal", unit: null, role: "dimension" },
          {
            id: "amount_tnd",
            labelFr: "Montant TND",
            unit: "currency",
            role: "measure",
            currencyCode: "TND",
          },
          {
            id: "amount_eur",
            labelFr: "Montant EUR",
            unit: "currency",
            role: "measure",
            currencyCode: "EUR",
          },
        ],
      }),
      {
        xFieldId: "channel",
        yFieldIds: ["amount_tnd", "amount_eur"],
      },
    );

    expect(mixedCurrencies).toEqual({
      ok: false,
      code: "mixed-units",
      messageFr: expect.stringContaining("devises différentes"),
    });
  });

  test("returns needs-new-result when sorting or expanding limit on a truncated result", () => {
    const truncatedResult = makeVerifiedResult({
      truncated: true,
      rowCountTotal: 1200,
    });

    const sorted = buildChartDataFromVerifiedResult(truncatedResult, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd"],
      presentation: { sort: "desc" },
    });
    const overLimit = buildChartDataFromVerifiedResult(truncatedResult, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd"],
      presentation: { limit: 10 },
    });
    const withinLimitUnsorted = buildChartDataFromVerifiedResult(truncatedResult, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd"],
      presentation: { sort: "none", limit: 2 },
    });

    expect(sorted).toEqual({
      ok: false,
      code: "needs-new-result",
      messageFr: expect.stringContaining("tronqué"),
    });
    expect(overLimit).toEqual({
      ok: false,
      code: "needs-new-result",
      messageFr: expect.stringContaining("tronqué"),
    });
    expect(withinLimitUnsorted.ok && withinLimitUnsorted.rows.length).toBe(2);
  });

  test("returns missing-field when xFieldId, yFieldIds, or a measure field cannot be resolved", () => {
    const verified = makeVerifiedResult();

    const missingX = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "unknown_dim",
      yFieldIds: ["amount_tnd"],
    });
    const missingY = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: ["amount_tnd", "unknown_measure"],
    });
    const emptyY = buildChartDataFromVerifiedResult(verified, {
      xFieldId: "channel",
      yFieldIds: [],
    });

    expect([missingX, missingY, emptyY]).toEqual([
      {
        ok: false,
        code: "missing-field",
        messageFr: expect.stringContaining("unknown_dim"),
      },
      {
        ok: false,
        code: "missing-field",
        messageFr: expect.stringContaining("unknown_measure"),
      },
      {
        ok: false,
        code: "missing-field",
        messageFr: expect.stringContaining("Aucun champ"),
      },
    ]);
  });

  test("maps ChartArtifactSourceKind values to localized provenance badges", () => {
    expect([
      getChartSourceBadge("verified-result"),
      getChartSourceBadge("explicit-synthetic"),
      getChartSourceBadge("legacy-dataset"),
    ]).toEqual([
      { labelFr: "Résultat vérifié", tone: "verified" },
      { labelFr: "Données illustratives", tone: "synthetic" },
      { labelFr: "Graphique historique", tone: "legacy" },
    ]);
  });
});
