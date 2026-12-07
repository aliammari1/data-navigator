import type { ResultCompleteness, ResultField, ResultRow, VerifiedResult } from "@dn/analytics";

/**
 * Provenance category for a chart artifact.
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
 * Input specification describing how to project a `VerifiedResult` into chart data.
 */
export interface ResultChartSpec {
  xFieldId: string;
  yFieldIds: string[];
  presentation?: ChartPresentation;
}

/**
 * Successful pure projection of a `VerifiedResult` into chart-ready fields and rows.
 */
export interface ResultChartDataSuccess {
  ok: true;
  xField: ResultField;
  yFields: ResultField[];
  rows: ResultRow[];
  title: string;
  chartType: string;
  truncated: boolean;
  rowCountTotal: number;
  completeness: ResultCompleteness;
}

/**
 * Structured refusal when a `VerifiedResult` cannot safely satisfy the requested chart spec.
 */
export interface ResultChartDataError {
  ok: false;
  code: "missing-field" | "mixed-units" | "needs-new-result";
  messageFr: string;
}

/**
 * Discriminated union returned by `buildChartDataFromVerifiedResult`.
 */
export type ResultChartDataResult = ResultChartDataSuccess | ResultChartDataError;

/**
 * Visual provenance badge metadata for a chart artifact source category.
 */
export interface ChartSourceBadge {
  labelFr: string;
  tone: "verified" | "legacy" | "synthetic";
}

function compareMetricValues(
  left: ResultRow[string],
  right: ResultRow[string],
  direction: "asc" | "desc",
): number {
  const leftNum = typeof left === "number" ? left : Number.NaN;
  const rightNum = typeof right === "number" ? right : Number.NaN;
  const leftValid = Number.isFinite(leftNum);
  const rightValid = Number.isFinite(rightNum);
  if (!leftValid && !rightValid) {
    return 0;
  }
  if (!leftValid) {
    return 1;
  }
  if (!rightValid) {
    return -1;
  }
  return direction === "asc" ? leftNum - rightNum : rightNum - leftNum;
}

/**
 * Projects a persisted `VerifiedResult` into chart-ready data purely in memory
 * (no SQL, no model call), enforcing field resolution, unit homogeneity, and
 * truncation truthfulness.
 */
export function buildChartDataFromVerifiedResult(
  result: VerifiedResult,
  spec: ResultChartSpec,
): ResultChartDataResult {
  const fieldsById = new Map<string, ResultField>();
  for (const field of result.fields) {
    fieldsById.set(field.id, field);
  }

  const xField = fieldsById.get(spec.xFieldId);
  if (!xField) {
    return {
      ok: false,
      code: "missing-field",
      messageFr: `Le champ « ${spec.xFieldId} » est introuvable dans le résultat vérifié.`,
    };
  }

  if (spec.yFieldIds.length === 0) {
    return {
      ok: false,
      code: "missing-field",
      messageFr: "Aucun champ de mesure spécifié pour le graphique.",
    };
  }

  const yFields: ResultField[] = [];
  for (const yFieldId of spec.yFieldIds) {
    const resolved = fieldsById.get(yFieldId);
    if (!resolved) {
      return {
        ok: false,
        code: "missing-field",
        messageFr: `Le champ « ${yFieldId} » est introuvable dans le résultat vérifié.`,
      };
    }
    yFields.push(resolved);
  }

  const distinctUnits = new Set(yFields.map((field) => field.unit));
  if (distinctUnits.size > 1) {
    return {
      ok: false,
      code: "mixed-units",
      messageFr: "Impossible de combiner des mesures aux unités différentes sur un même graphique.",
    };
  }

  const distinctCurrencies = new Set(
    yFields
      .map((field) => field.currencyCode)
      .filter((code): code is string => typeof code === "string" && code.length > 0),
  );
  if (distinctCurrencies.size > 1) {
    return {
      ok: false,
      code: "mixed-units",
      messageFr:
        "Impossible de combiner des mesures exprimées dans des devises différentes sur un même graphique.",
    };
  }

  const presentation = spec.presentation;
  const requestedSort = presentation?.sort;
  const requestedLimit = presentation?.limit;

  if (result.truncated) {
    if (requestedSort && requestedSort !== "none") {
      return {
        ok: false,
        code: "needs-new-result",
        messageFr:
          "Le résultat est tronqué : un nouveau calcul est nécessaire pour garantir un classement exact sur l'ensemble des données.",
      };
    }
    if (requestedLimit !== undefined && requestedLimit > result.rows.length) {
      return {
        ok: false,
        code: "needs-new-result",
        messageFr:
          "Le résultat tronqué ne contient pas assez de lignes pour la limite demandée ; un nouveau calcul est nécessaire.",
      };
    }
  }

  let rows: ResultRow[] = result.rows.map((row) => ({ ...row }));

  if (requestedSort === "asc" || requestedSort === "desc") {
    const primaryYFieldId = yFields[0].id;
    rows.sort((left, right) =>
      compareMetricValues(left[primaryYFieldId], right[primaryYFieldId], requestedSort),
    );
  }

  if (requestedLimit !== undefined && Number.isInteger(requestedLimit) && requestedLimit > 0) {
    rows = rows.slice(0, requestedLimit);
  }

  const customTitle = presentation?.title?.trim();
  const defaultTitle = `${yFields.map((field) => field.labelFr).join(" / ")} par ${xField.labelFr}`;

  return {
    ok: true,
    xField,
    yFields,
    rows,
    title: customTitle && customTitle.length > 0 ? customTitle : defaultTitle,
    chartType: presentation?.chartType ?? "bar",
    truncated: result.truncated,
    rowCountTotal: result.rowCountTotal,
    completeness: result.completeness,
  };
}

/**
 * Returns the localized French badge label and semantic tone for a chart artifact source kind.
 */
export function getChartSourceBadge(sourceKind: ChartArtifactSourceKind): ChartSourceBadge {
  switch (sourceKind) {
    case "verified-result":
      return { labelFr: "Résultat vérifié", tone: "verified" };
    case "explicit-synthetic":
      return { labelFr: "Données illustratives", tone: "synthetic" };
    case "legacy-dataset":
      return { labelFr: "Graphique historique", tone: "legacy" };
  }
}
