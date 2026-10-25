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

// ─── Outlier detection (IQR) ──────────────────────────────────────────────────

export function flagOutliers(values: number[]): boolean[] {
  if (values.length < 4) return values.map(() => false);
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = q3 - q1;
  const lo = q1 - 1.5 * iqr;
  const hi = q3 + 1.5 * iqr;
  return values.map((v) => v < lo || v > hi);
}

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
