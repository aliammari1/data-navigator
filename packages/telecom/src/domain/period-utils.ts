/**
 * Pure date-range helpers for the Unified Telecom Period feature (Spec 001).
 * All dates use ISO `YYYY-MM-DD` strings in UTC calendar arithmetic so local
 * timezone offsets never shift a day boundary.
 */

export interface TelecomPeriodRange {
  /** Inclusive start date (`YYYY-MM-DD`). */
  from: string;
  /** Inclusive end date (`YYYY-MM-DD`). */
  to: string;
}

export type TelecomPeriodPreset = "all" | "last-day" | "7d" | "14d" | "30d" | "current-month";

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

const SHORT_MONTHS_FR = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

export function isIsoDay(value: string | null | undefined): value is string {
  return typeof value === "string" && ISO_DAY_RE.test(value);
}

function toUtcMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso: string, deltaDays: number): string {
  return fromUtcMs(toUtcMs(iso) + deltaDays * MS_PER_DAY);
}

/** Inclusive calendar day count between `from` and `to` (at least 1). */
export function countPeriodDays(range: TelecomPeriodRange): number {
  if (!isIsoDay(range.from) || !isIsoDay(range.to)) return 1;
  const diff = Math.round((toUtcMs(range.to) - toUtcMs(range.from)) / MS_PER_DAY);
  return Math.max(1, diff + 1);
}

/** Normalize so `from <= to`. */
export function normalizePeriodRange(range: TelecomPeriodRange): TelecomPeriodRange {
  return range.from <= range.to ? range : { from: range.to, to: range.from };
}

/**
 * Clamp a period range to `[minDate, maxDate]`. Returns `null` (full dataset)
 * if the range is completely disjoint from the dataset bounds or invalid.
 */
export function clampPeriodToBounds(
  range: TelecomPeriodRange | null,
  minDate: string | null,
  maxDate: string | null,
): TelecomPeriodRange | null {
  if (!range || !isIsoDay(range.from) || !isIsoDay(range.to)) return null;
  if (!isIsoDay(minDate) || !isIsoDay(maxDate)) return normalizePeriodRange(range);
  const norm = normalizePeriodRange(range);
  if (norm.to < minDate || norm.from > maxDate) return null;
  const from = norm.from < minDate ? minDate : norm.from;
  const to = norm.to > maxDate ? maxDate : norm.to;
  return { from, to };
}

/** Compute a preset range anchored to the dataset's `[minDate, maxDate]`. */
export function computePresetRange(
  preset: TelecomPeriodPreset,
  minDate: string | null,
  maxDate: string | null,
): TelecomPeriodRange | null {
  if (preset === "all") return null;
  if (!isIsoDay(minDate) || !isIsoDay(maxDate)) return null;
  if (preset === "last-day") {
    return { from: maxDate, to: maxDate };
  }
  if (preset === "current-month") {
    const monthStart = `${maxDate.slice(0, 7)}-01`;
    return { from: monthStart < minDate ? minDate : monthStart, to: maxDate };
  }
  const span = preset === "7d" ? 6 : preset === "14d" ? 13 : 29;
  const candidateFrom = addDays(maxDate, -span);
  return { from: candidateFrom < minDate ? minDate : candidateFrom, to: maxDate };
}

/**
 * Step an active period backward (`-1`) or forward (`1`) by its window length.
 * For single-day ranges (`from === to`), steps across `availableDays` directly
 * so sparse datasets never land on empty gap days.
 */
export function stepPeriodRange(
  range: TelecomPeriodRange | null,
  direction: -1 | 1,
  availableDays: readonly string[],
): TelecomPeriodRange | null {
  if (availableDays.length === 0) return range;
  const minDate = availableDays[0];
  const maxDate = availableDays[availableDays.length - 1];

  if (!range) {
    return direction < 0 ? { from: minDate, to: minDate } : { from: maxDate, to: maxDate };
  }

  const norm = normalizePeriodRange(range);

  // Single-day stepping uses exact available days so we skip empty gaps cleanly.
  if (norm.from === norm.to) {
    const idx = availableDays.indexOf(norm.from);
    if (idx >= 0) {
      const nextIdx = Math.max(0, Math.min(availableDays.length - 1, idx + direction));
      const nextDay = availableDays[nextIdx];
      return { from: nextDay, to: nextDay };
    }
    // Nearest available day in the requested direction
    const fallback =
      direction < 0
        ? ([...availableDays].reverse().find((d) => d < norm.from) ?? minDate)
        : (availableDays.find((d) => d > norm.from) ?? maxDate);
    return { from: fallback, to: fallback };
  }

  const days = countPeriodDays(norm);
  const shift = direction * days;
  let nextFrom = addDays(norm.from, shift);
  let nextTo = addDays(norm.to, shift);

  if (nextFrom < minDate) {
    nextFrom = minDate;
    nextTo = addDays(minDate, days - 1);
    if (nextTo > maxDate) nextTo = maxDate;
  } else if (nextTo > maxDate) {
    nextTo = maxDate;
    nextFrom = addDays(maxDate, -(days - 1));
    if (nextFrom < minDate) nextFrom = minDate;
  }

  return { from: nextFrom, to: nextTo };
}

function formatShortDayFr(iso: string, includeYear: boolean): string {
  const [y, m, d] = iso.split("-").map(Number);
  const month = SHORT_MONTHS_FR[(m ?? 1) - 1] ?? "";
  return includeYear ? `${d} ${month} ${y}` : `${d} ${month}`;
}

/** Human-readable French label for the header period pill. */
export function formatPeriodLabel(range: TelecomPeriodRange | null): string {
  if (!range || !isIsoDay(range.from) || !isIsoDay(range.to)) {
    return "Tout le fichier";
  }
  const norm = normalizePeriodRange(range);
  if (norm.from === norm.to) {
    return formatShortDayFr(norm.from, true);
  }
  const sameYear = norm.from.slice(0, 4) === norm.to.slice(0, 4);
  const days = countPeriodDays(norm);
  return `${formatShortDayFr(norm.from, !sameYear)} – ${formatShortDayFr(norm.to, true)} · ${days} j`;
}
