"use client";

import {
  Activity,
  AlertTriangle,
  Calendar,
  Clock,
  Flame,
  Info,
  Layers,
  Sparkles,
  X,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";

export const DAYS_OF_WEEK = [
  { index: 1, label: "Lundi", short: "Lun" },
  { index: 2, label: "Mardi", short: "Mar" },
  { index: 3, label: "Mercredi", short: "Mer" },
  { index: 4, label: "Jeudi", short: "Jeu" },
  { index: 5, label: "Vendredi", short: "Ven" },
  { index: 6, label: "Samedi", short: "Sam" },
  { index: 7, label: "Dimanche", short: "Dim" },
] as const;

export interface HeatmapMatrixCell {
  day: number; // 1 (Lundi) .. 7 (Dimanche)
  hour: number; // 0 .. 23
  total: number;
  success: number;
  declined: number;
}

export type HeatmapMetric = "volume" | "declined" | "failureRate";

interface HourlyHeatmapMatrixProps {
  cells: HeatmapMatrixCell[];
  onCellClick?: (day: number, hour: number) => void;
  selectedDay?: number | null;
  selectedHour?: number | null;
}

export const HourlyHeatmapMatrix = memo(function HourlyHeatmapMatrix({
  cells,
  onCellClick,
  selectedDay: propSelectedDay,
  selectedHour: propSelectedHour,
}: HourlyHeatmapMatrixProps) {
  const [metric, setMetric] = useState<HeatmapMetric>("volume");
  const [hoveredCell, setHoveredCell] = useState<{ day: number; hour: number } | null>(null);
  const [internalSelectedCell, setInternalSelectedCell] = useState<{
    day: number;
    hour: number;
  } | null>(null);

  const activeDay = propSelectedDay ?? internalSelectedCell?.day ?? null;
  const activeHour = propSelectedHour ?? internalSelectedCell?.hour ?? null;

  // Index cells by `${day}:${hour}` for O(1) lookup
  const cellMap = useMemo(() => {
    const map = new Map<string, HeatmapMatrixCell>();
    for (const c of cells) {
      map.set(`${c.day}:${c.hour}`, c);
    }
    return map;
  }, [cells]);

  // Derive maximum values for color scale normalization
  const { maxVolume, maxDeclined, maxFailureRate, peakVolumeCell, peakDeclinedCell } =
    useMemo(() => {
      let maxVol = 0;
      let maxDec = 0;
      let maxRate = 0;
      let peakVol: HeatmapMatrixCell | null = null;
      let peakDec: HeatmapMatrixCell | null = null;

      for (const c of cells) {
        if (c.total > maxVol) {
          maxVol = c.total;
          peakVol = c;
        }
        if (c.declined > maxDec) {
          maxDec = c.declined;
          peakDec = c;
        }
        const rate = c.total > 0 ? (c.declined / c.total) * 100 : 0;
        if (rate > maxRate && c.total >= 10) {
          maxRate = rate;
        }
      }

      return {
        maxVolume: Math.max(maxVol, 1),
        maxDeclined: Math.max(maxDec, 1),
        maxFailureRate: Math.max(maxRate, 1),
        peakVolumeCell: peakVol,
        peakDeclinedCell: peakDec,
      };
    }, [cells]);

  // Color interpolator based on active metric
  const getCellBg = (cell?: HeatmapMatrixCell) => {
    if (!cell || cell.total === 0) return "bg-muted/15 border-border/20";
    if (metric === "volume") {
      const ratio = cell.total / maxVolume;
      if (ratio > 0.75) return "bg-blue-600 text-white font-medium border-blue-700";
      if (ratio > 0.5) return "bg-blue-500/80 text-white border-blue-500";
      if (ratio > 0.25) return "bg-blue-400/50 text-foreground border-blue-400/60";
      if (ratio > 0.05) return "bg-blue-300/30 text-foreground border-blue-300/40";
      return "bg-blue-200/15 text-muted-foreground border-blue-200/30";
    }
    if (metric === "declined") {
      const ratio = cell.declined / maxDeclined;
      if (ratio > 0.75) return "bg-rose-600 text-white font-medium border-rose-700";
      if (ratio > 0.5) return "bg-rose-500/80 text-white border-rose-500";
      if (ratio > 0.25) return "bg-rose-400/50 text-foreground border-rose-400/60";
      if (ratio > 0.05) return "bg-rose-300/30 text-foreground border-rose-300/40";
      return "bg-rose-200/15 text-muted-foreground border-rose-200/30";
    }
    // Failure Rate %
    const rate = cell.total > 0 ? (cell.declined / cell.total) * 100 : 0;
    const ratio = rate / maxFailureRate;
    if (ratio > 0.75) return "bg-amber-600 text-white font-medium border-amber-700";
    if (ratio > 0.5) return "bg-amber-500/80 text-white border-amber-500";
    if (ratio > 0.25) return "bg-amber-400/50 text-foreground border-amber-400/60";
    if (ratio > 0.05) return "bg-amber-300/30 text-foreground border-amber-300/40";
    return "bg-amber-200/15 text-muted-foreground border-amber-200/30";
  };

  const handleCellClick = (day: number, hour: number) => {
    if (activeDay === day && activeHour === hour) {
      setInternalSelectedCell(null);
      onCellClick?.(0, 0);
    } else {
      setInternalSelectedCell({ day, hour });
      onCellClick?.(day, hour);
    }
  };

  const getDayName = (dayIdx: number) => {
    return DAYS_OF_WEEK.find((d) => d.index === dayIdx)?.label || `Jour ${dayIdx}`;
  };

  const activeCellData =
    (hoveredCell && cellMap.get(`${hoveredCell.day}:${hoveredCell.hour}`)) ||
    (activeDay !== null && activeHour !== null && cellMap.get(`${activeDay}:${activeHour}`)) ||
    null;

  return (
    <div
      data-testid="hourly-heatmap-matrix-container"
      className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-xs"
    >
      {/* Header with Title and Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
            <Calendar className="size-4" />
          </span>
          <div>
            <h3 className="text-xs font-semibold tracking-tight text-foreground">
              Matrice Hebdomadaire (7j × 24h)
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Distribution horaire et densité des transactions & anomalies
            </p>
          </div>
        </div>

        {/* Metric Selector Buttons */}
        <div className="flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 p-0.5 text-xs">
          <button
            type="button"
            data-testid="matrix-metric-volume"
            onClick={() => setMetric("volume")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              metric === "volume"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Activity className="size-3" />
            <span>Volume</span>
          </button>
          <button
            type="button"
            data-testid="matrix-metric-declined"
            onClick={() => setMetric("declined")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              metric === "declined"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <AlertTriangle className="size-3 text-rose-500" />
            <span>Échecs</span>
          </button>
          <button
            type="button"
            data-testid="matrix-metric-rate"
            onClick={() => setMetric("failureRate")}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              metric === "failureRate"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Flame className="size-3 text-amber-500" />
            <span>Taux échec %</span>
          </button>
        </div>
      </div>

      {/* Highlights Banner: Peak Volume & Peak Incidents */}
      <div className="flex flex-wrap items-center gap-2">
        {peakVolumeCell && (
          <button
            type="button"
            data-testid="peak-volume-cell-badge"
            onClick={() => handleCellClick(peakVolumeCell.day, peakVolumeCell.hour)}
            className="flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-700 transition hover:bg-blue-500/20 dark:text-blue-300"
          >
            <Sparkles className="size-3 shrink-0" />
            <span>
              Pic volume :{" "}
              <strong>
                {getDayName(peakVolumeCell.day)} à {peakVolumeCell.hour}h
              </strong>{" "}
              ({fmtN(peakVolumeCell.total)} tx)
            </span>
          </button>
        )}

        {peakDeclinedCell && peakDeclinedCell.declined > 0 && (
          <button
            type="button"
            data-testid="peak-declined-cell-badge"
            onClick={() => handleCellClick(peakDeclinedCell.day, peakDeclinedCell.hour)}
            className="flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
          >
            <AlertTriangle className="size-3 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              Pic refus :{" "}
              <strong>
                {getDayName(peakDeclinedCell.day)} à {peakDeclinedCell.hour}h
              </strong>{" "}
              ({fmtN(peakDeclinedCell.declined)} échecs ·{" "}
              {fmtPct((peakDeclinedCell.declined / peakDeclinedCell.total) * 100)})
            </span>
          </button>
        )}

        {(activeDay !== null || activeHour !== null) && (
          <button
            type="button"
            data-testid="reset-matrix-filter"
            onClick={() => {
              setInternalSelectedCell(null);
              onCellClick?.(0, 0);
            }}
            className="ml-auto flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground hover:bg-muted/80"
          >
            <X className="size-3" />
            <span>Réinitialiser</span>
          </button>
        )}
      </div>

      {/* The 7x24 Heatmap Grid Table */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[640px]">
          {/* Hour labels header (00h to 23h) */}
          <div className="grid grid-cols-[56px_repeat(24,1fr)] gap-0.5 text-center font-mono text-[9px] text-muted-foreground pb-1">
            <span className="text-left font-sans text-[10px] font-semibold">Jour</span>
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="truncate">
                {h}h
              </span>
            ))}
          </div>

          {/* 7 Days of the week rows */}
          <div className="space-y-1">
            {DAYS_OF_WEEK.map((d) => (
              <div
                key={d.index}
                className="grid grid-cols-[56px_repeat(24,1fr)] items-center gap-0.5"
              >
                <span className="text-left text-xs font-medium text-foreground/80">{d.short}</span>

                {Array.from({ length: 24 }, (_, h) => {
                  const cell = cellMap.get(`${d.index}:${h}`);
                  const isSelected = activeDay === d.index && activeHour === h;
                  const isHovered = hoveredCell?.day === d.index && hoveredCell?.hour === h;
                  const bgClass = getCellBg(cell);

                  const displayValue = cell
                    ? metric === "volume"
                      ? cell.total >= 1000
                        ? `${Math.round(cell.total / 1000)}k`
                        : cell.total
                      : metric === "declined"
                        ? cell.declined
                        : cell.total > 0
                          ? `${Math.round((cell.declined / cell.total) * 100)}%`
                          : "0%"
                    : "—";

                  return (
                    <button
                      key={h}
                      type="button"
                      data-testid={`heatmap-cell-${d.index}-${h}`}
                      onClick={() => handleCellClick(d.index, h)}
                      onMouseEnter={() => setHoveredCell({ day: d.index, hour: h })}
                      onMouseLeave={() => setHoveredCell(null)}
                      title={`${d.label} ${h}h00 : ${cell ? fmtN(cell.total) : 0} tx (${cell ? fmtN(cell.declined) : 0} refus)`}
                      className={`relative flex h-7 items-center justify-center rounded border text-[9px] font-mono transition-transform ${bgClass} ${
                        isSelected
                          ? "ring-2 ring-primary ring-offset-1 z-10 scale-105 shadow-sm"
                          : isHovered
                            ? "scale-105 z-10 shadow-xs"
                            : ""
                      }`}
                    >
                      <span className="truncate px-0.5">{displayValue}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Active Cell Inspector Bar */}
      {activeCellData && (
        <div
          data-testid="heatmap-cell-inspector"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <Clock className="size-3.5 text-primary" />
            <span className="font-semibold text-foreground">
              {getDayName(activeCellData.day)} à {activeCellData.hour}h00 – {activeCellData.hour}h59
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] tabular-nums">
            <span>
              Total : <strong>{fmtN(activeCellData.total)}</strong> tx
            </span>
            <span>
              Succès : <strong className="text-emerald-600">{fmtN(activeCellData.success)}</strong>
            </span>
            <span>
              Échecs : <strong className="text-rose-600">{fmtN(activeCellData.declined)}</strong>
            </span>
            <span>
              Taux échec :{" "}
              <strong className="text-amber-600">
                {activeCellData.total > 0
                  ? fmtPct((activeCellData.declined / activeCellData.total) * 100)
                  : "0%"}
              </strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
});
