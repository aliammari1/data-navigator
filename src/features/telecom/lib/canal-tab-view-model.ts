import type { DateRange } from "react-day-picker";
import {
  addDaysISO,
  addMonths,
  diffDaysInclusive,
  isoDaysAgo,
  parseISODate,
  startOfMonth,
} from "@/features/telecom/lib/canal-dates";

export type CanalDatePresetId = "all" | "last" | "7d" | "30d";

export interface CanalDatePresetModel {
  id: CanalDatePresetId;
  label: string;
  from: string;
  to: string;
}

export interface CanalDateFilterModel {
  minD: string;
  maxD: string;
  hasAvailableDays: boolean;
  anchorMax: string;
  anchorMin: string;
  presets: CanalDatePresetModel[];
  isFiltered: boolean;
  selectedDays: number | null;
  fullRangeDays: number | null;
  isPartial: boolean;
  isCustomRange: boolean;
}

export function buildCanalDateFilterModel(
  availableDays: string[],
  dateFrom: string,
  dateTo: string,
): CanalDateFilterModel {
  const minD = availableDays[availableDays.length - 1] ?? "";
  const maxD = availableDays[0] ?? "";
  const hasAvailableDays = availableDays.length > 0;
  const anchorMax = maxD || isoDaysAgo(0);
  const anchorMin = minD || isoDaysAgo(29);
  const clampFrom = (iso: string) => (hasAvailableDays && iso < anchorMin ? anchorMin : iso);

  const presets: CanalDatePresetModel[] = [
    { id: "all", label: "Toute la donnée", from: minD, to: maxD },
    { id: "last", label: "Dernier jour", from: anchorMax, to: anchorMax },
    {
      id: "7d",
      label: "7 jours",
      from: hasAvailableDays ? clampFrom(addDaysISO(anchorMax, -6)) : isoDaysAgo(6),
      to: hasAvailableDays ? anchorMax : isoDaysAgo(0),
    },
    {
      id: "30d",
      label: "30 jours",
      from: hasAvailableDays ? clampFrom(addDaysISO(anchorMax, -29)) : isoDaysAgo(29),
      to: hasAvailableDays ? anchorMax : isoDaysAgo(0),
    },
  ];

  const isFiltered = Boolean(dateFrom || dateTo);
  const selectedDays = dateFrom && dateTo ? diffDaysInclusive(dateFrom, dateTo) : null;
  const fullRangeDays = minD && maxD ? diffDaysInclusive(minD, maxD) : null;
  const isPartial = isFiltered && selectedDays === null;
  const isCustomRange = isFiltered && !presets.some((p) => dateFrom === p.from && dateTo === p.to);

  return {
    minD,
    maxD,
    hasAvailableDays,
    anchorMax,
    anchorMin,
    presets,
    isFiltered,
    selectedDays,
    fullRangeDays,
    isPartial,
    isCustomRange,
  };
}

export type CanalPresetIconKey = "calendar" | "clock";

export function canalPresetIconKey(presetId: string): CanalPresetIconKey | undefined {
  if (presetId === "all") return "calendar";
  if (presetId === "last") return "clock";
  return undefined;
}

export function attachCanalPresetIcons<T extends { id: string }>(
  presets: T[],
): Array<T & { iconKey?: CanalPresetIconKey }> {
  return presets.map((p) => ({ ...p, iconKey: canalPresetIconKey(p.id) }));
}

export function buildCanalRangePickerModel(
  from: string,
  to: string,
  min: string,
  max: string,
  availableDays: string[],
) {
  const fromDate = parseISODate(from);
  const toDate = parseISODate(to);
  const minDate = parseISODate(min);
  const maxDate = parseISODate(max);
  const availableSet = new Set(availableDays);
  const selected: DateRange | undefined = fromDate ? { from: fromDate, to: toDate } : undefined;
  const anchor = toDate ?? maxDate ?? fromDate ?? minDate;
  const anchorIsLastMonth =
    anchor !== undefined &&
    maxDate !== undefined &&
    anchor.getFullYear() === maxDate.getFullYear() &&
    anchor.getMonth() === maxDate.getMonth();
  const defaultMonth =
    anchor === undefined
      ? undefined
      : anchorIsLastMonth
        ? addMonths(startOfMonth(anchor), -1)
        : startOfMonth(anchor);

  return { availableSet, selected, defaultMonth, fromDate, toDate, minDate, maxDate };
}
