/**
 * Unified mathematical and calculation utilities for telecom analytics.
 *
 * Provides single-pass tree aggregation, SLA success rate calculations,
 * average ticket metrics, and zero-drift proportional distributions.
 */

export interface MetricSummary {
  total: number;
  success: number;
  declined: number;
  instance: number;
  refund: number;
  submitted: number;
  amount: number;
}

export interface StatusPercentages {
  pSuccess: number;
  pDeclined: number;
  pInstance: number;
  pRefund: number;
  pSubmitted: number;
}

/**
 * Single-pass bottom-up aggregation for hierarchical trees.
 * Replaces multiple redundant array .reduce() passes with a single O(N) loop.
 */
export function aggregateMetrics<T extends MetricSummary>(items: readonly T[]): MetricSummary {
  let total = 0;
  let success = 0;
  let declined = 0;
  let instance = 0;
  let refund = 0;
  let submitted = 0;
  let amount = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    total += item.total;
    success += item.success;
    declined += item.declined;
    instance += item.instance;
    refund += item.refund;
    submitted += item.submitted;
    amount += item.amount;
  }

  return {
    total,
    success,
    declined,
    instance,
    refund,
    submitted,
    amount: Math.round(amount * 100) / 100,
  };
}

/**
 * Computes success rate (0 to 100) safely without NaN or division by zero.
 */
export function calculateSuccessRate(success: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (success / total) * 100));
}

/**
 * Computes average ticket (amount / success) aligned with telecom domain rules.
 * Falls back to amount / total if success is 0, or 0 if total is 0.
 */
export function calculateAverageTicket(amount: number, success: number, total = 0): number {
  if (success > 0) return amount / success;
  if (total > 0) return amount / total;
  return 0;
}

/**
 * Computes exact percentages for all 5 transaction statuses.
 * Ensures that 100% of the distribution is represented without unallocated gaps.
 */
export function calculateStatusPercentages(item: {
  total: number;
  success: number;
  declined: number;
  instance: number;
  refund?: number;
  submitted?: number;
}): StatusPercentages {
  const { total, success, declined, instance, refund = 0, submitted = 0 } = item;
  if (total <= 0) {
    return {
      pSuccess: 0,
      pDeclined: 0,
      pInstance: 0,
      pRefund: 0,
      pSubmitted: 0,
    };
  }

  return {
    pSuccess: (success / total) * 100,
    pDeclined: (declined / total) * 100,
    pInstance: (instance / total) * 100,
    pRefund: (refund / total) * 100,
    pSubmitted: (submitted / total) * 100,
  };
}

/**
 * Splits an integer total into parts matching fractional weights with 0 rounding drift.
 * Uses the largest-remainder / Hamilton method so that the sum of parts exactly equals total.
 */
export function splitTotalByWeights(total: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  if (weights.length === 1) return [total];
  if (total <= 0) return new Array(weights.length).fill(0);

  const sumW = weights.reduce((s, w) => s + w, 0) || 1;
  const quotas = weights.map((w) => (total * w) / sumW);
  const floors = quotas.map((q) => Math.floor(q));
  let remainder = total - floors.reduce((s, f) => s + f, 0);

  const remainderIndices = quotas
    .map((q, idx) => ({ remainder: q - floors[idx], idx }))
    .sort((a, b) => b.remainder - a.remainder);

  const result = [...floors];
  for (let i = 0; i < remainderIndices.length && remainder > 0; i++) {
    result[remainderIndices[i].idx]++;
    remainder--;
  }

  return result;
}
