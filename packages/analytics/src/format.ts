const numberFormatPool = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  let formatter = numberFormatPool.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("fr-FR", options);
    numberFormatPool.set(key, formatter);
  }
  return formatter;
}

export function fmtN(n: number, dec = 0): string {
  return getNumberFormatter(`n:${dec}`, {
    maximumFractionDigits: dec,
    minimumFractionDigits: dec,
  }).format(n);
}

export function fmtCompact(n: number): string {
  return getNumberFormatter("compact:1", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

export function fmtAmount(n: number): string {
  return getNumberFormatter("amount:3", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(n);
}

export function fmtCurrencyDinars(amount: number): { full: string; compact: string } {
  const rounded = Math.round(amount);
  const full = getNumberFormatter("cur:0", { maximumFractionDigits: 0 }).format(rounded);
  const compact = getNumberFormatter("cur:compact", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(amount);
  return { full: `${full} TND`, compact: `${compact} TND` };
}

export function fmtAverageTicket(avg: number): string {
  if (!Number.isFinite(avg)) return "—";
  if (avg === 0) return "0 TND";
  const formatted = getNumberFormatter("ticket:2", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(avg);
  return `${formatted} TND`;
}

export function fmtPct(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n > 0 && n < 0.1) return "<0,1\u00a0%";
  const floored = Math.floor(n * 10) / 10;
  const value = getNumberFormatter("pct:1", { maximumFractionDigits: 1 }).format(floored || 0);
  return `${value}\u00a0%`;
}

export function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  if (ms < 1000) return `${fmtN(ms)}\u00a0ms`;
  return `${fmtN(ms / 1000, 2)}\u00a0s`;
}

export function safeNum(v: unknown): number {
  let val = v;
  if (ArrayBuffer.isView(val) && !(val instanceof DataView)) {
    val = (val as unknown as ArrayLike<unknown>)[0];
  }
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function movingAverage(arr: number[], window: number): number[] {
  if (window < 1 || arr.length < window) return [];
  const result: number[] = [];
  let sum = arr.slice(0, window).reduce((a, b) => a + b, 0);
  result.push(sum / window);
  for (let i = window; i < arr.length; i++) {
    sum += arr[i] - arr[i - window];
    result.push(sum / window);
  }
  return result;
}
