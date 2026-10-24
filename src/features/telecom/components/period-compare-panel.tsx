"use client";

import { ArrowDown, ArrowRight, ArrowUp, Calendar, Scale, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePeriodKpiCompare } from "@/features/telecom/hooks/use-period-kpi-compare";
import {
  previousMonthPeriod,
  previousPeriod,
  previousYearPeriod,
} from "@/features/telecom/lib/period-view-model";
import type { PeriodValue } from "@/features/telecom/lib/telecom-presentation";
import type { ColumnMapping } from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { PeriodFilterBar } from "./period-filter-bar";

function DeltaBadge({
  className,
  label,
  direction,
}: {
  className: string;
  label: string;
  direction: "up" | "down" | "flat";
}) {
  const Icon = direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : ArrowRight;
  return (
    <Badge variant="outline" className={cn("gap-1 font-bold text-[10px]", className)}>
      <Icon className="size-3" />
      {label}
    </Badge>
  );
}

export function PeriodComparePanel({
  table,
  mapping,
  initialA,
  initialB,
}: {
  table: string;
  mapping: ColumnMapping;
  initialA: PeriodValue;
  initialB: PeriodValue;
}) {
  const { a, setA, b, setB, rows, executiveKpis, loading, error, refresh } = usePeriodKpiCompare(
    table,
    mapping,
    initialA,
    initialB,
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Scale className="w-4 h-4 text-violet-500" />
        <span className="text-sm font-semibold text-foreground">Comparaison de périodes</span>
        <span className="text-xs text-muted-foreground">
          A vs B — delta calculé sur la période A
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div>
          <div className="text-[10px] uppercase font-bold tracking-wide text-indigo-600 dark:text-indigo-400 mb-1">
            Période A
          </div>
          <PeriodFilterBar value={a} onChange={setA} />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <div className="text-[10px] uppercase font-bold tracking-wide text-fuchsia-600 dark:text-fuchsia-400">
              Période B (référence)
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="preset-prev-period-btn"
                onClick={() => setB(previousPeriod(a))}
                className="h-5 px-1.5 text-[9px] font-medium"
                title="Période précédente identique (durée égale)"
              >
                Précédente
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="preset-prev-month-btn"
                onClick={() => setB(previousMonthPeriod(a))}
                className="h-5 px-1.5 text-[9px] font-medium"
                title="Décaler de 30 jours dans le passé"
              >
                Mois -1
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="preset-prev-year-btn"
                onClick={() => setB(previousYearPeriod(a))}
                className="h-5 px-1.5 text-[9px] font-medium"
                title="Décaler de 365 jours dans le passé"
              >
                Année -1
              </Button>
            </div>
          </div>
          <PeriodFilterBar value={b} onChange={setB} />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </div>
      )}

      {executiveKpis.length > 0 && (
        <div
          data-testid="period-compare-kpi-summary"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {executiveKpis.map((kpi) => (
            <div
              key={kpi.key}
              data-testid={`executive-kpi-card-${kpi.key}`}
              className="rounded-xl border border-border bg-card p-3 shadow-2xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wide">
                  {kpi.title}
                </span>
                <DeltaBadge
                  className={kpi.deltaBadge.className}
                  label={kpi.deltaBadge.label}
                  direction={kpi.deltaBadge.direction}
                />
              </div>
              <div className="text-xl font-black text-foreground tabular-nums truncate">
                {kpi.valueA}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                Réf (B) : <span className="text-foreground/80 font-medium">{kpi.valueB}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <Table className="text-xs">
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/40">
              <TableHead className="px-3 py-2 text-left text-[10px] uppercase font-semibold text-muted-foreground">
                Indicateur
              </TableHead>
              <TableHead className="px-3 py-2 text-right text-[10px] uppercase font-semibold text-indigo-600 dark:text-indigo-400">
                A
              </TableHead>
              <TableHead className="px-3 py-2 text-right text-[10px] uppercase font-semibold text-fuchsia-600 dark:text-fuchsia-400">
                B
              </TableHead>
              <TableHead className="px-3 py-2 text-right text-[10px] uppercase font-semibold text-muted-foreground">
                Δ A vs B
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.label} className="border-b border-border last:border-0">
                <TableCell className="px-3 py-2 text-foreground font-medium">{r.label}</TableCell>
                <TableCell className="px-3 py-2 text-right tabular-nums text-foreground">
                  {r.a}
                </TableCell>
                <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                  {r.b}
                </TableCell>
                <TableCell className="px-3 py-2 text-right">
                  <DeltaBadge
                    className={r.deltaBadge.className}
                    label={r.deltaBadge.label}
                    direction={r.deltaBadge.direction}
                  />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && !error && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="px-3 py-6 text-center text-xs text-muted-foreground"
                >
                  {loading ? "Calcul…" : "Aucune donnée."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
