"use client";

import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTimeTravelPlayback } from "@/features/telecom/hooks/use-time-travel-playback";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

interface TimeTravelAppbarWidgetProps {
  hourly?: Types.HourlyRow[];
  totalTransactions?: number;
  replayDate?: string | null;
  replayDates?: string[];
  replayLoading?: boolean;
  replayError?: string | null;
  onReplayDateChange?: (date: string | null) => void;
  className?: string;
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dateOptionFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatReplayDate(date: string | null) {
  return date ? dateFormatter.format(new Date(`${date}T00:00:00Z`)) : "Toutes dates";
}

function ReplayDateCombobox({
  replayDate,
  replayDates,
  onReplayDateChange,
}: {
  replayDate: string | null;
  replayDates: string[];
  onReplayDateChange: (date: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const filteredDates = useMemo(() => {
    if (!search.trim()) return replayDates;
    const q = search.toLowerCase();
    return replayDates.filter((date) => {
      const formatted = dateOptionFormatter.format(new Date(`${date}T00:00:00Z`)).toLowerCase();
      return date.toLowerCase().includes(q) || formatted.includes(q);
    });
  }, [replayDates, search]);

  const selectDate = (date: string | null) => {
    onReplayDateChange(date);
    setOpen(false);
    setSearch("");
  };

  return (
    <div ref={containerRef} className="relative min-w-44 max-w-56">
      {/* Modern styled combobox trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs text-foreground shadow-2xs transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-primary",
          open && "border-primary/60 ring-1 ring-primary/40",
        )}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <div className="flex min-w-0 items-center gap-1.5 truncate">
          <CalendarDays className="size-3.5 shrink-0 text-primary" />
          <span className="truncate font-medium">
            {replayDate
              ? dateOptionFormatter.format(new Date(`${replayDate}T00:00:00Z`))
              : "Toutes dates"}
          </span>
          {!replayDate && (
            <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-semibold text-primary">
              Global
            </span>
          )}
        </div>
        <ChevronsUpDown className="size-3 shrink-0 text-muted-foreground opacity-70" />
      </button>

      {/* Accessible native select mirror for test harnesses & assistive tech */}
      <select
        id="telecom-replay-date"
        aria-label="Date du rejeu"
        value={replayDate ?? ""}
        onChange={(event) => onReplayDateChange(event.target.value || null)}
        className="sr-only"
        tabIndex={-1}
      >
        <option value="">Toutes dates</option>
        {replayDates.map((date) => (
          <option key={date} value={date}>
            {dateOptionFormatter.format(new Date(`${date}T00:00:00Z`))}
          </option>
        ))}
      </select>

      {/* Combobox Dropdown Popover */}
      {open && (
        <div
          role="listbox"
          aria-label="Dates du rejeu"
          className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-border/80 bg-popover/98 p-1 text-popover-foreground shadow-xl backdrop-blur-md animate-in fade-in-0 zoom-in-95"
        >
          {replayDates.length > 4 && (
            <div className="relative mb-1 px-1 pt-0.5">
              <Search className="absolute left-2.5 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Filtrer une date…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setOpen(false);
                }}
                className="h-6.5 w-full rounded-md border border-border/70 bg-muted/40 pr-2 pl-6.5 text-[11px] placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
              />
            </div>
          )}

          <div className="max-h-48 overflow-y-auto space-y-0.5">
            {/* Global All Dates Option */}
            <button
              type="button"
              role="option"
              aria-selected={replayDate === null}
              onClick={() => selectDate(null)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                replayDate === null
                  ? "bg-primary/15 font-semibold text-primary"
                  : "hover:bg-muted/60 text-foreground",
              )}
            >
              <div className="flex items-center gap-1.5">
                <Sparkles className="size-3 text-primary" />
                <span>Toutes dates</span>
                <span className="rounded bg-primary/10 px-1 py-0.2 text-[9px] font-semibold text-primary">
                  Global
                </span>
              </div>
              {replayDate === null && <Check className="size-3 text-primary shrink-0" />}
            </button>

            {/* Individual Dates */}
            {filteredDates.map((date) => {
              const isSelected = replayDate === date;
              const formatted = dateOptionFormatter.format(new Date(`${date}T00:00:00Z`));
              return (
                <button
                  key={date}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => selectDate(date)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                    isSelected
                      ? "bg-primary/15 font-semibold text-primary"
                      : "hover:bg-muted/60 text-foreground",
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="size-3 text-muted-foreground" />
                    <span className="tabular-nums">{formatted}</span>
                  </div>
                  {isSelected && <Check className="size-3 text-primary shrink-0" />}
                </button>
              );
            })}

            {filteredDates.length === 0 && (
              <div className="px-2 py-2 text-center text-[11px] text-muted-foreground">
                Aucune date trouvée
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const TimeTravelAppbarWidget = memo(function TimeTravelAppbarWidget({
  hourly = [],
  totalTransactions = 0,
  replayDate = null,
  replayDates = [],
  replayLoading = false,
  replayError = null,
  onReplayDateChange,
  className,
}: TimeTravelAppbarWidgetProps) {
  useTimeTravelPlayback();
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const isPlayingScrubber = useTelecomTimeStore((s) => s.isPlayingScrubber);
  const playbackSpeed = useTelecomTimeStore((s) => s.playbackSpeed);
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const simulatedSlaMap = useTelecomTimeStore((s) => s.simulatedSlaMap);
  const peerCount = useTelecomTimeStore((s) => s.peerCount);
  const isCrossWindowSyncEnabled = useTelecomTimeStore((s) => s.isCrossWindowSyncEnabled);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const setIsPlayingScrubber = useTelecomTimeStore((s) => s.setIsPlayingScrubber);
  const togglePlayScrubber = useTelecomTimeStore((s) => s.togglePlayScrubber);
  const stepHour = useTelecomTimeStore((s) => s.stepHour);
  const setPlaybackSpeed = useTelecomTimeStore((s) => s.setPlaybackSpeed);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);
  const resetSimulatedSla = useTelecomTimeStore((s) => s.resetSimulatedSla);
  const resetTimeTravel = useTelecomTimeStore((s) => s.resetTimeTravel);

  const hourlyMap = useMemo(() => new Map(hourly.map((row) => [row.hour, row])), [hourly]);
  const peak = hourly.length
    ? hourly.reduce((best, row) => (row.total > best.total ? row : best))
    : null;
  const selectedRow = selectedHour === null ? null : hourlyMap.get(selectedHour);
  const simulatedCount = Object.keys(simulatedSlaMap).length;
  const replayUnavailable = replayLoading || Boolean(replayError) || hourly.length === 0;
  const periodLabel =
    selectedHour === null
      ? "Jour complet"
      : `${selectedHour.toString().padStart(2, "0")}:00–${selectedHour.toString().padStart(2, "0")}:59`;
  const selectedTotal = selectedHour === null ? totalTransactions : (selectedRow?.total ?? 0);
  const quickHours = [9, 13, ...(peak && ![9, 13, 20].includes(peak.hour) ? [peak.hour] : []), 20];

  const selectHour = (hour: number | null) => {
    setIsPlayingScrubber(false);
    setSelectedHour(hour);
  };

  return (
    <Popover>
      <div
        className={cn(
          "inline-flex h-9 shrink-0 items-stretch overflow-hidden rounded-xl border border-primary/35 bg-primary/10 text-primary shadow-xs",
          className,
        )}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex min-w-0 items-center gap-2 px-3 text-xs font-semibold hover:bg-primary/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            aria-label={`${formatReplayDate(replayDate)} · ${periodLabel}. Ouvrir la machine temporelle`}
          >
            <Clock3 className="size-4 shrink-0" />
            <span className="max-w-40 truncate tabular-nums">
              {replayLoading ? "Chargement…" : `${formatReplayDate(replayDate)} · ${periodLabel}`}
            </span>
            <ChevronDown className="size-3.5 shrink-0 opacity-70" />
          </button>
        </PopoverTrigger>
        <span className="my-1.5 w-px bg-primary/25" aria-hidden="true" />
        <button
          type="button"
          onClick={togglePlayScrubber}
          disabled={replayUnavailable}
          className={cn(
            "flex w-9 items-center justify-center hover:bg-primary/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary disabled:opacity-40",
            isPlayingScrubber && "bg-primary text-primary-foreground hover:bg-primary/90",
          )}
          aria-label={isPlayingScrubber ? "Mettre en pause" : "Rejouer"}
          title={isPlayingScrubber ? "Mettre en pause" : "Rejouer la journée"}
        >
          {isPlayingScrubber ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
      </div>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-xl border border-primary/25 bg-popover p-0 font-sans shadow-xl"
        style={{
          fontFamily: 'var(--font-data-navigator-sans, "Outfit", "Poppins", system-ui, sans-serif)',
        }}
      >
        <div className="border-b border-border bg-primary/5 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">Rejeu temporel</div>
              <p className="text-xs text-muted-foreground">Parcourir les transactions par heure</p>
            </div>
            <span className="rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold tabular-nums text-primary">
              {fmtN(selectedTotal)} tx
            </span>
          </div>
          {onReplayDateChange && replayDates.length > 0 && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <label
                htmlFor="telecom-replay-date"
                className="text-xs font-medium text-muted-foreground shrink-0"
              >
                Date
              </label>
              <ReplayDateCombobox
                replayDate={replayDate}
                replayDates={replayDates}
                onReplayDateChange={onReplayDateChange}
              />
            </div>
          )}
        </div>

        <div className="px-4 py-3">
          {replayError && (
            <p role="alert" className="mb-3 text-xs text-destructive">
              {replayError}
            </p>
          )}
          {!replayLoading && !replayError && hourly.length === 0 && (
            <p className="mb-3 text-xs text-muted-foreground">
              Aucune donnée horaire pour cette date.
            </p>
          )}
          <div className="flex items-end justify-between gap-2 rounded-lg bg-primary/7 px-2.5 py-2">
            <div>
              <div className="text-xl font-semibold tabular-nums leading-none text-primary">
                {periodLabel}
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {selectedRow
                  ? `${fmtAmount(selectedRow.amount)} TND · ${fmtPct(selectedRow.total ? (selectedRow.success / selectedRow.total) * 100 : 0)} de réussite`
                  : peak
                    ? `Pic réel ${peak.hour.toString().padStart(2, "0")}h · ${fmtN(peak.total)} tx`
                    : "Sélectionnez un jour pour commencer"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => selectHour(null)}
              aria-pressed={selectedHour === null}
              className={cn(
                "shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium hover:bg-primary/10",
                selectedHour === null
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-border text-muted-foreground",
              )}
            >
              Jour complet
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={23}
            value={selectedHour ?? 0}
            onChange={(event) => selectHour(Number(event.target.value))}
            disabled={replayUnavailable}
            aria-label="Heure du rejeu"
            aria-valuetext={
              selectedHour === null ? "Jour complet" : `${selectedHour}:00 à ${selectedHour}:59`
            }
            className={cn(
              "mt-4 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-primary/20 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-sm [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-background [&::-moz-range-thumb]:bg-primary",
              selectedHour === null &&
                "bg-primary/40 [&::-webkit-slider-thumb]:opacity-0 [&::-moz-range-thumb]:opacity-0",
            )}
          />
          <div
            className="mt-0.5 flex justify-between text-[10px] tabular-nums text-muted-foreground"
            aria-hidden="true"
          >
            <span>00h</span>
            <span>06h</span>
            <span>12h</span>
            <span>18h</span>
            <span>23h</span>
          </div>
          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepHour(-1)}
              disabled={replayUnavailable || isPlayingScrubber}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground shadow-2xs transition-colors hover:bg-muted disabled:opacity-40"
              aria-label="Heure précédente"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={togglePlayScrubber}
              disabled={replayUnavailable}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-semibold text-primary-foreground shadow-2xs transition-all hover:bg-primary/90 disabled:opacity-40"
              aria-label={isPlayingScrubber ? "Mettre en pause" : "Rejouer"}
            >
              {isPlayingScrubber ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {isPlayingScrubber ? "Pause" : "Rejouer"}
            </button>
            <button
              type="button"
              onClick={() => stepHour(1)}
              disabled={replayUnavailable || isPlayingScrubber}
              className="flex size-8 items-center justify-center rounded-lg border border-border/80 bg-background text-foreground shadow-2xs transition-colors hover:bg-muted disabled:opacity-40"
              aria-label="Heure suivante"
            >
              <ChevronRight className="size-4" />
            </button>
            <div className="flex h-8 items-center rounded-lg border border-border/80 bg-muted/40 p-0.5 text-xs">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
                    playbackSpeed === spd
                      ? "bg-background text-foreground shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  aria-label={`Vitesse ${spd}x`}
                  aria-pressed={playbackSpeed === spd}
                >
                  {spd}×
                </button>
              ))}
            </div>
            <select
              aria-label="Vitesse du rejeu"
              value={playbackSpeed}
              onChange={(event) => setPlaybackSpeed(Number(event.target.value) as 1 | 2 | 4)}
              className="sr-only"
              tabIndex={-1}
            >
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickHours.map((hour) => (
              <button
                key={hour}
                type="button"
                onClick={() => selectHour(hour)}
                disabled={replayUnavailable}
                aria-pressed={selectedHour === hour}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums shadow-2xs transition-colors disabled:opacity-40",
                  selectedHour === hour
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/70 bg-background text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                )}
              >
                {peak?.hour === hour ? "Pic " : ""}
                {hour.toString().padStart(2, "0")}h
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          {peerCount > 0 && isCrossWindowSyncEnabled && <span>{peerCount + 1} fenêtres liées</span>}
          <button
            type="button"
            onClick={() =>
              window.open(
                window.location.href,
                "_blank",
                "width=1280,height=860,menubar=no,toolbar=no,location=no,status=no",
              )
            }
            className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline"
            aria-label="Détacher la vue liée"
          >
            <ExternalLink className="size-3" /> Détacher
          </button>
          {selectedCanalId && (
            <button
              type="button"
              onClick={() => setSelectedCanalId(null)}
              className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-1"
              aria-label="Désélectionner le canal"
            >
              Canal {selectedCanalId}
              <X className="size-3" />
            </button>
          )}
          {simulatedCount > 0 && (
            <button
              type="button"
              onClick={resetSimulatedSla}
              className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-1"
              aria-label="Annuler les simulations"
            >
              {simulatedCount} simulation(s)
              <X className="size-3" />
            </button>
          )}
          {(selectedHour !== null || selectedCanalId || simulatedCount > 0) && (
            <button
              type="button"
              onClick={resetTimeTravel}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <RotateCcw className="size-3" /> Réinitialiser les filtres
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
});
