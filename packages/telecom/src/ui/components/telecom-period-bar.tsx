"use client";

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Calendar } from "@dn/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@dn/ui/popover";
import { Switch } from "@dn/ui/switch";
import { cn } from "@dn/ui/utils";
import { fr } from "date-fns/locale";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  RotateCcw,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { parseISODate, toISODate } from "../../domain/canal-dates";
import {
  computePresetRange,
  formatPeriodLabel,
  type TelecomPeriodPreset,
} from "../../domain/period-utils";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";

const PRESETS: ReadonlyArray<{ id: TelecomPeriodPreset; label: string }> = [
  { id: "all", label: "Tout le fichier" },
  { id: "last-day", label: "Dernier jour" },
  { id: "7d", label: "7 derniers jours" },
  { id: "14d", label: "14 derniers jours" },
  { id: "30d", label: "30 derniers jours" },
  { id: "current-month", label: "Mois en cours" },
];

/**
 * Two clicks pick a range: the first sets the start, the second the end (in either order).
 * A click after a complete range starts a new one instead of stretching the old range.
 */
function nextDraft(draft: DateRange | undefined, day: Date): DateRange {
  if (!draft?.from || draft.to) {
    return { from: day, to: undefined };
  }
  return day < draft.from ? { from: day, to: draft.from } : { from: draft.from, to: day };
}

export interface TelecomPeriodBarProps {
  disabled?: boolean;
  className?: string;
}

/**
 * Unified global Telecom Period Selector (Spec 001).
 * Single source of truth for all Telecom tabs, Exports, and Moudir AI context.
 */
export const TelecomPeriodBar = memo(function TelecomPeriodBar({
  disabled = false,
  className,
}: TelecomPeriodBarProps) {
  const periodRange = useTelecomTimeStore((s) => s.periodRange);
  const activePreset = useTelecomTimeStore((s) => s.activePreset);
  const comparePrevious = useTelecomTimeStore((s) => s.comparePrevious);
  const availableDays = useTelecomTimeStore((s) => s.availableDays);
  const setPeriodRange = useTelecomTimeStore((s) => s.setPeriodRange);
  const stepPeriod = useTelecomTimeStore((s) => s.stepPeriod);
  const setComparePrevious = useTelecomTimeStore((s) => s.setComparePrevious);
  const resetPeriod = useTelecomTimeStore((s) => s.resetPeriod);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();

  const minDate = availableDays[0] ?? null;
  const maxDate = availableDays[availableDays.length - 1] ?? null;
  const hasDateColumn = availableDays.length > 0;
  const isSingleDayDataset = availableDays.length <= 1;
  const isDisabled = disabled || !hasDateColumn;

  const canStepBack =
    !isDisabled &&
    !isSingleDayDataset &&
    (!periodRange || (minDate !== null && periodRange.from > minDate));
  const canStepForward =
    !isDisabled &&
    !isSingleDayDataset &&
    (!periodRange || (maxDate !== null && periodRange.to < maxDate));

  const availableSet = useMemo(() => new Set(availableDays), [availableDays]);
  const draftFrom = draft?.from ? toISODate(draft.from) : "";
  const draftTo = draft?.to ? toISODate(draft.to) : "";
  const draftChanged =
    draftFrom !== (periodRange?.from ?? "") || draftTo !== (periodRange?.to ?? "");

  const label = hasDateColumn ? formatPeriodLabel(periodRange) : "Aucune colonne date";

  const handleOpenChange = (next: boolean): void => {
    if (next) {
      setDraft(
        periodRange
          ? { from: parseISODate(periodRange.from), to: parseISODate(periodRange.to) }
          : undefined,
      );
    }
    setOpen(next);
  };

  const applyCustomRange = (): void => {
    if (!draftFrom || !draftTo) return;
    setPeriodRange({ from: draftFrom, to: draftTo }, true, "custom");
    setOpen(false);
  };

  return (
    <div
      data-testid="telecom-period-bar"
      className={cn("inline-flex items-center gap-1", className)}
    >
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!canStepBack}
        onClick={() => stepPeriod(-1)}
        aria-label="Période précédente"
        title="Période précédente"
        className="h-8 w-7 rounded-lg"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </Button>

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDisabled}
            title={
              hasDateColumn
                ? "Sélectionner la période globale pour tout le rapport Télécom"
                : "Aucune colonne date détectée dans ce jeu de données"
            }
            className={cn(
              "h-8 gap-2 rounded-lg px-2.5 text-xs font-medium",
              periodRange && "border-primary/40 bg-primary/5 text-foreground",
            )}
          >
            <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="tabular-nums">{label}</span>
            {comparePrevious && periodRange && (
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-normal">
                vs préc.
              </Badge>
            )}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="w-[min(calc(100vw-1.5rem),34rem)] gap-0 overflow-hidden p-0"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Période du rapport</p>
              {minDate && maxDate && (
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  Données disponibles : {formatPeriodLabel({ from: minDate, to: maxDate })}
                </p>
              )}
            </div>
            {periodRange && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-2 h-7 gap-1.5 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  resetPeriod();
                  setOpen(false);
                }}
              >
                <RotateCcw className="size-3.5" />
                Réinitialiser
              </Button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row">
            {/* Presets apply immediately: they are the fast path. */}
            <nav
              aria-label="Périodes prédéfinies"
              className="grid grid-cols-2 gap-0.5 border-b border-border p-2 sm:flex sm:w-44 sm:flex-none sm:flex-col sm:border-r sm:border-b-0"
            >
              {PRESETS.map((preset) => {
                const isActive =
                  preset.id === "all" ? periodRange === null : activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    className={cn(
                      "flex h-8 items-center justify-between gap-2 rounded-md px-2.5 text-left text-xs transition-colors",
                      isActive
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-foreground hover:bg-muted",
                    )}
                    onClick={() => {
                      setPeriodRange(
                        computePresetRange(preset.id, minDate, maxDate),
                        true,
                        preset.id,
                      );
                      setOpen(false);
                    }}
                  >
                    {preset.label}
                    {isActive && <Check className="size-3.5 flex-none" />}
                  </button>
                );
              })}
            </nav>

            {/* Custom range: pick two days, then apply. */}
            <div className="flex min-w-0 flex-1 flex-col items-center">
              <Calendar
                mode="range"
                locale={fr}
                selected={draft}
                onSelect={(_range, day) => setDraft(nextDraft(draft, day))}
                defaultMonth={
                  draft?.to ?? draft?.from ?? (maxDate ? parseISODate(maxDate) : undefined)
                }
                startMonth={minDate ? parseISODate(minDate) : undefined}
                endMonth={maxDate ? parseISODate(maxDate) : undefined}
                disabled={(date) => !availableSet.has(toISODate(date))}
                className="p-3"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-2.5">
            <p
              className="min-w-0 truncate text-xs text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {draftFrom && draftTo ? (
                <span className="font-medium text-foreground">
                  {formatPeriodLabel({ from: draftFrom, to: draftTo })}
                </span>
              ) : draftFrom ? (
                "Choisissez le dernier jour"
              ) : (
                "Choisissez le premier jour"
              )}
            </p>
            <Button
              type="button"
              size="sm"
              className="h-8 flex-none px-3 text-xs"
              disabled={!draftFrom || !draftTo || !draftChanged}
              onClick={applyCustomRange}
            >
              Appliquer
            </Button>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-border px-4 py-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <GitCompare className="size-4 flex-none text-muted-foreground" />
              <span className="min-w-0">
                <span className="block text-xs font-medium text-foreground">
                  Comparer à la période précédente
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {!periodRange || isSingleDayDataset
                    ? "Choisissez d'abord une période"
                    : "Affiche les variations (%) sur les KPIs"}
                </span>
              </span>
            </span>
            <Switch
              checked={comparePrevious}
              onCheckedChange={setComparePrevious}
              disabled={!periodRange || isSingleDayDataset}
              aria-label="Comparer à la période précédente"
            />
          </label>
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={!canStepForward}
        onClick={() => stepPeriod(1)}
        aria-label="Période suivante"
        title="Période suivante"
        className="h-8 w-7 rounded-lg"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
});
