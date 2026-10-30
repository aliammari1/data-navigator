"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FastForward,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { memo, useMemo } from "react";
import { useTimeTravelPlayback } from "@/features/telecom/hooks/use-time-travel-playback";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export interface TelecomPlaybackScrubberProps {
  hourly: Types.HourlyRow[];
  className?: string;
  compact?: boolean;
}

export const TelecomPlaybackScrubber = memo(function TelecomPlaybackScrubber({
  hourly = [],
  className = "",
  compact = false,
}: TelecomPlaybackScrubberProps) {
  useTimeTravelPlayback();

  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const isPlayingScrubber = useTelecomTimeStore((s) => s.isPlayingScrubber);
  const playbackSpeed = useTelecomTimeStore((s) => s.playbackSpeed);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const togglePlayScrubber = useTelecomTimeStore((s) => s.togglePlayScrubber);
  const stepHour = useTelecomTimeStore((s) => s.stepHour);
  const setPlaybackSpeed = useTelecomTimeStore((s) => s.setPlaybackSpeed);

  // Derive maximum volume and full 24-hour index map
  const { hourMap, maxVolume, totalDayVolume, totalDaySuccess, totalDayDeclined } = useMemo(() => {
    const map = new Map<number, Types.HourlyRow>();
    let max = 1;
    let dayTotal = 0;
    let daySuccess = 0;
    let dayDeclined = 0;

    for (const r of hourly) {
      map.set(r.hour, r);
      if (r.total > max) max = r.total;
      dayTotal += r.total;
      daySuccess += r.success;
      dayDeclined += r.declined;
    }
    return {
      hourMap: map,
      maxVolume: max,
      totalDayVolume: dayTotal,
      totalDaySuccess: daySuccess,
      totalDayDeclined: dayDeclined,
    };
  }, [hourly]);

  const activeRow = useMemo(() => {
    return selectedHour !== null ? (hourMap.get(selectedHour) ?? null) : null;
  }, [selectedHour, hourMap]);

  return (
    <div
      data-testid="telecom-playback-scrubber"
      className={`flex flex-col gap-3 rounded-xl border border-border bg-card/60 p-3.5 backdrop-blur-xs shadow-xs ${className}`}
    >
      {/* ── Control Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Clock className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">
                Simulateur de Trafic & Rejeu d'Anomalies
              </span>
              <span
                data-testid="playback-active-hour-badge"
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  selectedHour !== null
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {selectedHour !== null
                  ? `${selectedHour}h00 – ${selectedHour}h59`
                  : "Journée entière"}
              </span>
            </div>
            {!compact && (
              <p className="text-[11px] text-muted-foreground">
                Scrubbez la chronologie ou lancez le rejeu automatique pour observer la propagation
                des anomalies.
              </p>
            )}
          </div>
        </div>

        {/* ── Transport Controls ── */}
        <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-lg border border-border/60">
          <button
            type="button"
            data-testid="playback-step-prev"
            onClick={() => stepHour(-1)}
            aria-label="Heure précédente"
            title="Heure précédente (Reculer d'1 heure)"
            className="flex size-7 items-center justify-center rounded-md text-foreground/80 hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            <SkipBack className="size-3.5" />
          </button>

          <button
            type="button"
            data-testid="playback-toggle-play"
            onClick={togglePlayScrubber}
            aria-label={isPlayingScrubber ? "Mettre en pause" : "Lancer la lecture"}
            title={isPlayingScrubber ? "Mettre en pause" : "Lancer le rejeu automatique"}
            className={`flex size-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
              isPlayingScrubber
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-background text-foreground hover:bg-primary/10 hover:text-primary"
            }`}
          >
            {isPlayingScrubber ? (
              <Pause className="size-3.5" />
            ) : (
              <Play className="size-3.5 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            data-testid="playback-step-next"
            onClick={() => stepHour(1)}
            aria-label="Heure suivante"
            title="Heure suivante (Avancer d'1 heure)"
            className="flex size-7 items-center justify-center rounded-md text-foreground/80 hover:bg-background hover:text-foreground transition-colors cursor-pointer"
          >
            <SkipForward className="size-3.5" />
          </button>

          <div className="mx-1 h-3.5 w-px bg-border/80" />

          {/* Speed Selector */}
          <div className="flex items-center gap-0.5">
            {([1, 2, 4] as const).map((speed) => (
              <button
                key={speed}
                type="button"
                data-testid={`playback-speed-${speed}`}
                onClick={() => setPlaybackSpeed(speed)}
                aria-label={`Vitesse ${speed}x`}
                className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${
                  playbackSpeed === speed
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-background hover:text-foreground"
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>

          {selectedHour !== null && (
            <>
              <div className="mx-1 h-3.5 w-px bg-border/80" />
              <button
                type="button"
                data-testid="playback-reset-hour"
                onClick={() => {
                  setSelectedHour(null);
                  useTelecomTimeStore.getState().setIsPlayingScrubber(false);
                }}
                title="Réinitialiser à la journée entière"
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="size-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── 24-Hour Timeline Scrubber Track ── */}
      <div className="flex flex-col gap-1.5" data-testid="playback-scrubber-track">
        <div className="flex items-end gap-1 h-14 w-full pt-1 px-1">
          {Array.from({ length: 24 }).map((_, hour) => {
            const row = hourMap.get(hour);
            const total = row?.total ?? 0;
            const declined = row?.declined ?? 0;
            const success = row?.success ?? 0;
            const isSelected = selectedHour === hour;

            const heightPct = Math.max(12, Math.round((total / maxVolume) * 100));
            const declinedRate = total > 0 ? (declined / total) * 100 : 0;

            let barColor = "bg-muted-foreground/30";
            if (total > 0) {
              if (declinedRate >= 15) {
                barColor = "bg-rose-500 dark:bg-rose-600";
              } else if (declinedRate >= 8) {
                barColor = "bg-amber-500 dark:bg-amber-600";
              } else {
                barColor = "bg-emerald-500 dark:bg-emerald-600";
              }
            }

            return (
              <button
                key={hour}
                type="button"
                data-testid={`scrubber-hour-bar-${hour}`}
                onClick={() => setSelectedHour(isSelected ? null : hour)}
                aria-label={`Heure ${hour}h, ${fmtN(total)} transactions, ${fmtN(declined)} échecs`}
                title={`${hour}h00 – ${hour}h59: ${fmtN(total)} tx, ${fmtPct(total > 0 ? (success / total) * 100 : 0)} succès, ${fmtN(declined)} refus`}
                className={`group relative flex-1 flex flex-col justify-end items-center h-full rounded-xs transition-all cursor-pointer ${
                  isSelected ? "scale-y-105 z-10" : "hover:opacity-85"
                }`}
              >
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-xs transition-all ${barColor} ${
                    isSelected ? "ring-2 ring-primary ring-offset-1 bg-primary" : ""
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* ── Hour Axis Ticks ── */}
        <div className="flex justify-between px-1 text-[9px] font-mono text-muted-foreground/80 select-none">
          <span>00h</span>
          <span>04h</span>
          <span>08h</span>
          <span>12h</span>
          <span>16h</span>
          <span>20h</span>
          <span>23h</span>
        </div>
      </div>

      {/* ── Active Metrics Summary Banner ── */}
      <div
        data-testid="playback-active-summary"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-muted/30 p-2.5 border border-border/50 text-xs"
      >
        <div>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">
            Volume Transactions
          </span>
          <div
            className="font-semibold text-sm tabular-nums text-foreground mt-0.5"
            data-testid="summary-volume"
          >
            {fmtN(activeRow ? activeRow.total : totalDayVolume)} tx
          </div>
        </div>

        <div>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">
            Taux de Succès
          </span>
          <div
            className="font-semibold text-sm tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5"
            data-testid="summary-success"
          >
            {activeRow
              ? fmtPct(activeRow.total > 0 ? (activeRow.success / activeRow.total) * 100 : 0)
              : fmtPct(totalDayVolume > 0 ? (totalDaySuccess / totalDayVolume) * 100 : 0)}
          </div>
        </div>

        <div>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">
            Transactions Refusées
          </span>
          <div
            className="font-semibold text-sm tabular-nums text-rose-600 dark:text-rose-400 mt-0.5"
            data-testid="summary-declined"
          >
            {fmtN(activeRow ? activeRow.declined : totalDayDeclined)} refus
          </div>
        </div>

        <div>
          <span className="text-[10px] uppercase font-bold text-muted-foreground">
            Diagnostic Statut
          </span>
          <div className="mt-0.5" data-testid="summary-status-badge">
            {(() => {
              const currentTotal = activeRow ? activeRow.total : totalDayVolume;
              const currentDeclined = activeRow ? activeRow.declined : totalDayDeclined;
              const failureRate = currentTotal > 0 ? (currentDeclined / currentTotal) * 100 : 0;

              if (failureRate >= 15) {
                return (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                    <AlertOctagon className="size-3 shrink-0" />
                    Incident critique
                  </span>
                );
              }
              if (failureRate >= 8) {
                return (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="size-3 shrink-0" />
                    Pic d'échecs
                  </span>
                );
              }
              return (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="size-3 shrink-0" />
                  Nominal
                </span>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
});
