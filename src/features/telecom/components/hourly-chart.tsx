"use client";

import { AlertTriangle, Clock, Flame, RotateCcw } from "lucide-react";
import { memo, useMemo } from "react";
import { EChart } from "@/features/telecom/components/echart";
import { TelecomPlaybackScrubber } from "@/features/telecom/components/telecom-playback-scrubber";
import { TelecomSLABanner } from "@/features/telecom/components/telecom-sla-banner";
import { useHourlyChartOption } from "@/features/telecom/hooks/use-hourly-chart";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export const HourlyChart = memo(function HourlyChart({
  data,
  highlightHour,
}: {
  data: Types.HourlyRow[];
  highlightHour?: number | null;
}) {
  const storeHour = useTelecomTimeStore((s) => s.selectedHour);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const activeHour = highlightHour !== undefined ? highlightHour : storeHour;

  const option = useHourlyChartOption(data, activeHour);

  const { peakVolume, peakFailure, activeStats, avgVolume } = useMemo(() => {
    if (!data.length) {
      return { peakVolume: null, peakFailure: null, activeStats: null, avgVolume: 0 };
    }
    const peakVolume = data.reduce(
      (max, r) => (r.total > (max?.total ?? 0) ? r : max),
      null as Types.HourlyRow | null,
    );
    const peakFailure = data.reduce(
      (max, r) => (r.declined > (max?.declined ?? 0) ? r : max),
      null as Types.HourlyRow | null,
    );
    const activeStats =
      activeHour !== null ? (data.find((r) => r.hour === activeHour) ?? null) : null;
    const avgVolume = Math.round(data.reduce((s, r) => s + r.total, 0) / (data.length || 1));
    return { peakVolume, peakFailure, activeStats, avgVolume };
  }, [data, activeHour]);

  return (
    <div className="flex flex-col gap-2.5" data-testid="hourly-chart-container">
      {/* ── Interactive SLA Anomaly Notification Center Banner ── */}
      <TelecomSLABanner hourly={data} />

      {/* ── Peak Hour Badges & Filter Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {peakVolume && peakVolume.total > 0 && (
            <button
              type="button"
              data-testid="peak-volume-badge"
              onClick={() =>
                setSelectedHour(activeHour === peakVolume.hour ? null : peakVolume.hour)
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                activeHour === peakVolume.hour
                  ? "bg-amber-500 text-white shadow-xs ring-2 ring-amber-400/50"
                  : "bg-amber-50 text-amber-800 border border-amber-200/80 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60"
              }`}
              title="Cliquer pour filtrer sur l'heure de pointe de volume"
            >
              <Flame className="size-3 text-amber-500 dark:text-amber-400" />
              <span>
                Heure de pointe : <b>{peakVolume.hour}h</b> ({fmtN(peakVolume.total)} tx)
              </span>
            </button>
          )}

          {peakFailure && peakFailure.declined > 0 && (
            <button
              type="button"
              data-testid="peak-failure-badge"
              onClick={() =>
                setSelectedHour(activeHour === peakFailure.hour ? null : peakFailure.hour)
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                activeHour === peakFailure.hour
                  ? "bg-rose-500 text-white shadow-xs ring-2 ring-rose-400/50"
                  : "bg-rose-50 text-rose-800 border border-rose-200/80 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
              }`}
              title="Cliquer pour filtrer sur le pic d'échecs"
            >
              <AlertTriangle className="size-3 text-rose-500 dark:text-rose-400" />
              <span>
                Pic d'échecs : <b>{peakFailure.hour}h</b> ({fmtN(peakFailure.declined)} refus)
              </span>
            </button>
          )}
        </div>

        {activeHour !== null && (
          <button
            type="button"
            data-testid="reset-hour-filter-btn"
            onClick={() => setSelectedHour(null)}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground font-medium px-2 py-0.5 rounded hover:bg-accent transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3" />
            Toute la journée
          </button>
        )}
      </div>

      {/* ── Active Selection or Baseline Context ── */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
        {activeStats ? (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 font-semibold text-foreground">
              <Clock className="size-3 text-primary" />
              {activeStats.hour}h00 – {activeStats.hour}h59 :
            </span>
            <span className="tabular-nums">
              <b>{fmtN(activeStats.total)}</b> tx
            </span>
            <span>·</span>
            <span className="tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
              {fmtPct(activeStats.total > 0 ? (activeStats.success / activeStats.total) * 100 : 0)}{" "}
              succès
            </span>
            <span>·</span>
            <span className="tabular-nums">{fmtAmount(activeStats.amount)}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span>Moyenne 24h : ~{fmtN(avgVolume)} transactions / heure</span>
          </div>
        )}
      </div>

      <EChart option={option} height={200} />
      <TelecomPlaybackScrubber hourly={data} compact={true} />
    </div>
  );
});
