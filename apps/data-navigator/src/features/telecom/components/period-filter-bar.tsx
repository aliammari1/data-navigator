"use client";

import { Calendar, Clock, Database, RefreshCw, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type { PeriodValue } from "@/features/telecom/lib/telecom-presentation";

import type { PeriodValue } from "@/features/telecom/lib/telecom-presentation";

const PRESETS: Array<{ key: string; label: string; days: number; singleDay?: boolean }> = [
  { key: "today", label: "Aujourd'hui", days: 0, singleDay: true },
  { key: "1d", label: "J-1", days: 1, singleDay: true },
  { key: "7d", label: "7 jours", days: 7 },
  { key: "30d", label: "30 jours", days: 30 },
  { key: "90d", label: "90 jours", days: 90 },
];

function dateNDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function PeriodFilterBar({
  value,
  onChange,
  onApply,
  busy,
  availableDays,
}: {
  value: PeriodValue;
  onChange: (next: PeriodValue) => void;
  onApply?: () => void;
  busy?: boolean;
  availableDays?: string[];
}) {
  const sortedDays = [...(availableDays ?? [])].sort((a, b) => b.localeCompare(a));
  const minD = sortedDays.at(-1) ?? "";
  const maxD = sortedDays[0] ?? "";
  const hasAvailableDays = sortedDays.length > 0;
  const invalidRange = Boolean(value.from && value.to && value.from > value.to);
  const dataPresetButtons = hasAvailableDays
    ? [
        {
          key: "latest",
          label: "Dernier jour chargé",
          icon: Clock,
          value: { from: maxD, to: maxD },
        },
        {
          key: "latest7",
          label: "7 derniers jours chargés",
          icon: Calendar,
          value: { from: sortedDays[Math.min(6, sortedDays.length - 1)] ?? minD, to: maxD },
        },
        {
          key: "all",
          label: "Toute la donnée",
          icon: Database,
          value: { from: minD, to: maxD },
        },
      ]
    : [];

  return (
    <div className="rounded-xl border border-border bg-card p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Calendar className="w-3.5 h-3.5 text-primary" />
          Période
        </div>

        {hasAvailableDays && (
          <Badge variant="outline" className="text-[10px] font-mono text-muted-foreground">
            Données disponibles: {minD} → {maxD}
          </Badge>
        )}

        {invalidRange && (
          <Badge variant="destructive" className="text-[10px]">
            La date de début doit précéder la date de fin.
          </Badge>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <Input
            type="date"
            aria-label="Date de début"
            value={value.from}
            min={minD || undefined}
            max={value.to || maxD || undefined}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="h-8 px-2 text-xs w-[130px]"
          />
          <span className="text-xs text-muted-foreground">→</span>
          <Input
            type="date"
            aria-label="Date de fin"
            value={value.to}
            min={value.from || minD || undefined}
            max={maxD || undefined}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="h-8 px-2 text-xs w-[130px]"
          />
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {dataPresetButtons.map((p) => {
            const Icon = p.icon;
            const active = value.from === p.value.from && value.to === p.value.to;
            return (
              <Button
                key={p.key}
                type="button"
                variant={active ? "secondary" : "outline"}
                size="sm"
                onClick={() => onChange(p.value)}
                className={`h-8 px-2 text-[11px] gap-1 ${
                  active ? "border-primary/40 bg-primary/10 text-primary font-semibold" : ""
                }`}
              >
                <Icon className="w-3 h-3" />
                {p.label}
              </Button>
            );
          })}
          {!hasAvailableDays &&
            PRESETS.map((p) => {
              const from = dateNDaysAgo(p.singleDay ? p.days : p.days - 1);
              const to = p.singleDay ? from : dateNDaysAgo(0);
              const active = value.from === from && value.to === to;
              return (
                <Button
                  key={p.key}
                  type="button"
                  variant={active ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => onChange({ from, to })}
                  className={`h-8 px-2 text-[11px] ${
                    active ? "border-primary/40 bg-primary/10 text-primary font-semibold" : ""
                  }`}
                >
                  {p.label}
                </Button>
              );
            })}
        </div>

        {onApply && (
          <Button
            type="button"
            size="sm"
            onClick={onApply}
            disabled={busy || invalidRange}
            className="ml-auto h-8 px-3 text-[11px] font-semibold gap-1"
          >
            {busy ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
            Appliquer
          </Button>
        )}
      </div>
    </div>
  );
}

export { defaultPeriod } from "@/features/telecom/lib/telecom-presentation";
