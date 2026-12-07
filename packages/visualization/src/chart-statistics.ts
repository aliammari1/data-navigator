/**
 * Pure deterministic chart statistics used by chart option builders for
 * trendlines and outlier marking.
 */

import { linearRegression, linearRegressionLine } from "simple-statistics";

export { detectOutliersIQR as flagOutliers } from "./chart-math.js";

/** Compute a least-squares linear trendline for an ordered numeric series. */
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
