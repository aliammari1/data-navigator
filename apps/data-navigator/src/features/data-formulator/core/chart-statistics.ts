/**
 * Data Formulator — chart math helpers.
 *
 * Historically this file also held a ~700-line rule-based NL→chart/derive engine
 * (regex patterns, fuzzy column matching, best-effort fallbacks). That is gone:
 * all natural-language → chart / SQL work now runs through the offline AI
 * inference lane. What remains here are two pure, deterministic
 * statistics used by the chart renderer for trendlines and outlier marking.
 */

import { linearRegression, linearRegressionLine } from "simple-statistics";

export { detectOutliersIQR as flagOutliers } from "@dn/visualization";

// ─── Linear trendline (least squares) ─────────────────────────────────────────

export function linearTrendline(values: number[]): number[] {
  const n = values.length;
  if (n < 2) return values.slice();
  const points = values.map((y, x) => [x, y] as [number, number]);
  const reg = linearRegression(points);
  if (!Number.isFinite(reg.m) || !Number.isFinite(reg.b)) {
    const meanY = values.reduce((a, b) => a + b, 0) / n;
    return values.map(() => meanY);
  }
  const line = linearRegressionLine(reg);
  return values.map((_, i) => line(i));
}
