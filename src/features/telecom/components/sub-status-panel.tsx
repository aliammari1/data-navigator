"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSubStatusPresentation } from "@/features/telecom/hooks/use-sub-status-breakdown";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { SUB_STATUS_PARENT_META } from "@/features/telecom/lib/telecom-presentation";
import type { ColumnMapping } from "@/features/telecom/types";

export function SubStatusPanel({
  table,
  mapping,
  dateFrom,
  dateTo,
}: {
  table: string;
  mapping: ColumnMapping;
  dateFrom: string;
  dateTo: string;
}) {
  const { grouped, totals, loading, error, refresh, rows } = useSubStatusPresentation(
    table,
    mapping,
    dateFrom,
    dateTo,
  );

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-xs text-destructive"
      >
        <span>{error}</span>
        <Button type="button" variant="outline" size="sm" onClick={refresh}>
          Réessayer
        </Button>
      </div>
    );
  }

  if (loading && rows.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="text-xs text-muted-foreground animate-pulse">Calcul des sous-statuts…</div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-xs text-muted-foreground">
        Aucune donnée pour la période.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {Object.entries(SUB_STATUS_PARENT_META).map(([key, meta]) => {
          const t = totals[key] ?? { n: 0, amt: 0 };
          const Icon = meta.icon;
          return (
            <div key={key} className={`rounded-xl border p-3 ${meta.bg}`}>
              <div className="flex items-center gap-2 mb-1">
                <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
                <span className="text-[11px] font-semibold text-foreground">{meta.label}</span>
              </div>
              <div className="text-xl font-black tabular-nums">{fmtN(t.n)}</div>
              <div className="text-[10px] text-muted-foreground tabular-nums">
                {fmtAmount(t.amt)} TND
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          <span className="text-xs font-semibold">Détail par sous-statut (per spec)</span>
          <span className="text-[10px] text-muted-foreground ml-auto">
            {rows.length} codes actifs
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-0 divide-y md:divide-y-0 md:divide-x divide-border">
          {Object.entries(SUB_STATUS_PARENT_META).map(([parent, meta]) => {
            const list = grouped.get(parent) ?? [];
            if (list.length === 0) return null;
            return (
              <div key={parent} className="p-3 space-y-1.5">
                <div className={`text-[10px] uppercase font-bold tracking-wide ${meta.color}`}>
                  {meta.label}
                </div>
                {list.map((r) => (
                  <div key={r.code} className="flex items-center justify-between text-xs gap-2">
                    <span className="font-mono text-foreground">{r.code}</span>
                    <div className="flex items-center gap-3 text-muted-foreground tabular-nums">
                      <span className="text-foreground font-medium">{fmtN(r.count)}</span>
                      <span className="text-[10px] w-12 text-right">{fmtPct(r.share)}</span>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
