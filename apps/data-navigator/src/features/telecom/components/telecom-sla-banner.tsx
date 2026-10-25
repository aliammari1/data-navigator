"use client";

import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FastForward,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";

export const SLA_TARGET_PERCENT = 95;

export interface TelecomSLABannerProps {
  hourly: Types.HourlyRow[];
  slaTarget?: number;
  className?: string;
}

export interface SLABreachDetail {
  hour: number;
  total: number;
  success: number;
  declined: number;
  amount: number;
  successRate: number;
  gap: number; // e.g. -15 pts
  severity: "critical" | "warning";
}

export const TelecomSLABanner = memo(function TelecomSLABanner({
  hourly = [],
  slaTarget = SLA_TARGET_PERCENT,
  className = "",
}: TelecomSLABannerProps) {
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const [dismissed, setDismissed] = useState(false);

  const { breachHours, worstBreach, totalCompromised, isHealthy, avgSuccessRate } = useMemo(() => {
    if (!hourly.length) {
      return {
        breachHours: [],
        worstBreach: null,
        totalCompromised: 0,
        isHealthy: true,
        avgSuccessRate: 100,
      };
    }

    const breaches: SLABreachDetail[] = [];
    let dayTotal = 0;
    let daySuccess = 0;
    let dayCompromised = 0;

    for (const r of hourly) {
      dayTotal += r.total;
      daySuccess += r.success;

      if (r.total >= 10) {
        const rate = (r.success / r.total) * 100;
        if (rate < slaTarget) {
          const gap = rate - slaTarget;
          const severity: "critical" | "warning" = rate < 90 ? "critical" : "warning";
          breaches.push({
            hour: r.hour,
            total: r.total,
            success: r.success,
            declined: r.declined,
            amount: r.amount,
            successRate: rate,
            gap,
            severity,
          });
          dayCompromised += r.declined;
        }
      }
    }

    // Sort breaches: worst success rate first
    breaches.sort((a, b) => a.successRate - b.successRate);

    const worst = breaches.length > 0 ? breaches[0] : null;
    const avg = dayTotal > 0 ? (daySuccess / dayTotal) * 100 : 100;

    return {
      breachHours: breaches,
      worstBreach: worst,
      totalCompromised: dayCompromised,
      isHealthy: breaches.length === 0,
      avgSuccessRate: avg,
    };
  }, [hourly, slaTarget]);

  if (dismissed) return null;

  if (isHealthy) {
    return (
      <div
        data-testid="sla-healthy-badge"
        className={`flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 ${className}`}
      >
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="font-medium">SLA 24h Respecté (≥ {slaTarget}%)</span>
          <span className="text-[11px] opacity-80">
            · Moyenne journalière {fmtPct(avgSuccessRate)}
          </span>
        </div>
        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
          0 incident SLA
        </span>
      </div>
    );
  }

  const isCritical = worstBreach?.severity === "critical";

  return (
    <div
      data-testid="telecom-sla-anomaly-banner"
      className={`rounded-xl border p-3 shadow-xs transition-all ${
        isCritical
          ? "border-rose-500/30 bg-rose-500/10 text-rose-950 dark:text-rose-200"
          : "border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 pb-2">
        <div className="flex items-center gap-2">
          {isCritical ? (
            <AlertOctagon className="size-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              data-testid="sla-severity-badge"
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isCritical ? "bg-rose-600 text-white" : "bg-amber-600 text-white"
              }`}
            >
              {isCritical ? "Violation SLA Critique" : "Vigilance SLA"}
            </span>
            <span className="text-xs font-semibold">
              {breachHours.length} heure{breachHours.length > 1 ? "s" : ""} sous la cible de{" "}
              {slaTarget}%
            </span>
            <span className="text-[11px] opacity-80">
              ({fmtN(totalCompromised)} échecs cumulés)
            </span>
          </div>
        </div>

        <Button
          size="icon"
          variant="ghost"
          data-testid="dismiss-sla-banner-btn"
          className="size-6 text-muted-foreground hover:text-foreground -mr-1"
          onClick={() => setDismissed(true)}
          title="Masquer la bannière"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      {worstBreach && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium">
              <span>Pic d'anomalie :</span>
              <span className="font-bold underline decoration-rose-500/50">
                {worstBreach.hour}h00 – {worstBreach.hour}h59
              </span>
              <span>· Taux de succès {fmtPct(worstBreach.successRate)}</span>
              <span className="font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                ({worstBreach.gap.toFixed(1)} pts)
              </span>
            </div>
            <p className="text-[11px] opacity-80">
              {fmtN(worstBreach.declined)} transactions refusées sur {fmtN(worstBreach.total)} tx (
              {fmtAmount(worstBreach.amount)})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={isCritical ? "destructive" : "default"}
              data-testid="jump-to-sla-breach-btn"
              className="h-7 gap-1 px-2.5 text-xs font-medium shadow-xs"
              onClick={() => setSelectedHour(worstBreach.hour)}
            >
              <FastForward className="size-3.5" />
              Inspecter {worstBreach.hour}h dans le simulateur
            </Button>
          </div>
        </div>
      )}

      {/* Quick breach hour filter pills */}
      {breachHours.length > 1 && (
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pt-1.5 border-t border-current/10 text-[11px]">
          <span className="text-[10px] uppercase font-semibold opacity-75 shrink-0">
            Heures compromises :
          </span>
          {breachHours.map((b) => {
            const isSelected = selectedHour === b.hour;
            return (
              <button
                key={b.hour}
                type="button"
                data-testid={`sla-breach-chip-${b.hour}`}
                onClick={() => setSelectedHour(isSelected ? null : b.hour)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-all cursor-pointer border ${
                  isSelected
                    ? "bg-foreground text-background border-foreground font-bold shadow-xs"
                    : "bg-background/80 text-foreground border-current/20 hover:bg-background"
                }`}
              >
                <span>{b.hour}h</span>
                <span className="text-[10px] opacity-80">({fmtPct(b.successRate)})</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
