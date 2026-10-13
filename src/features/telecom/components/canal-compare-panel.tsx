"use client";

import { BarChart2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EChart } from "@/features/telecom/components/echart";
import { type ChannelGroup, COMPARE_GROUPS } from "@/features/telecom/lib/canal-groups";
import { DEEP_CANAL_HIERARCHY } from "@/features/telecom/lib/canal-hierarchy";
import { buildCanalCompareBarOption } from "@/features/telecom/lib/chart-options";
import { fmtAmount, fmtN } from "@/features/telecom/lib/format";
import type { SpecChRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { cn } from "@/shared/utils";

const LEVEL_PRESETS: Array<{ id: string; label: string; groups: ChannelGroup[] }> = [
  {
    id: "default",
    label: "Groupes de la page (13)",
    groups: COMPARE_GROUPS,
  },
  {
    id: "l2",
    label: "Catégories",
    groups: DEEP_CANAL_HIERARCHY.map((node) => ({
      label: node.label,
      channels: node.channels,
      color: node.color,
    })),
  },
  {
    id: "l3",
    label: "Types de produits",
    groups: [
      {
        label: "Recharge Voix",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.channels ?? [],
        color: "#34d399",
      },
      {
        label: "Recharge DATA",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[1]?.channels ?? [],
        color: "#5eead4",
      },
      {
        label: "Evoucher on Demand",
        channels: DEEP_CANAL_HIERARCHY[4]?.children?.[0]?.channels ?? [],
        color: "#c084fc",
      },
      {
        label: "Voucher Par Batch",
        channels: DEEP_CANAL_HIERARCHY[4]?.children?.[1]?.channels ?? [],
        color: "#d8b4fe",
      },
    ],
  },
  {
    id: "l4",
    label: "Lignes bénéficiaires",
    groups: [
      {
        label: "Lignes Fixes (Voix)",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.channels ?? [],
        color: "#6ee7b7",
      },
      {
        label: "Lignes Mobiles (Voix)",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.channels ?? [],
        color: "#a7f3d0",
      },
      {
        label: "Internet Sabba (DATA)",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[1]?.children?.[0]?.channels ?? [],
        color: "#99f6e4",
      },
      {
        label: "Evoucher DATA",
        channels: DEEP_CANAL_HIERARCHY[1]?.children?.[1]?.children?.[1]?.channels ?? [],
        color: "#ccfbf1",
      },
    ],
  },
  {
    id: "l5",
    label: "Produits",
    groups: [
      {
        label: "Fixe par TTCASH",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.children?.[0]?.channels ?? [],
        color: "#a7f3d0",
      },
      {
        label: "Fixe par Voucher",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.children?.[1]?.channels ?? [],
        color: "#d1fae5",
      },
      {
        label: "Mobile par TTCASH",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.children?.[0]?.channels ?? [],
        color: "#6ee7b7",
      },
      {
        label: "Mobile par Voucher",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.children?.[1]?.channels ?? [],
        color: "#34d399",
      },
    ],
  },
  {
    id: "l5-vouchers",
    label: "Sous-types Vouchers",
    groups: [
      {
        label: "Fixe — Evoucher On Demand (1.1.1.2.1)",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.children?.[2]?.channels ?? [],
        color: "#a6e3a1",
      },
      {
        label: "Fixe — Legacy Voucher (1.1.1.2.2)",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.children?.[3]?.channels ?? [],
        color: "#f9e2af",
      },
      {
        label: "Fixe — TBT Voucher (1.1.1.2.3)",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[0]?.children?.[4]?.channels ?? [],
        color: "#cba6f7",
      },
      {
        label: "Mobile — Legacy Voucher (1.1.2.2)",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.children?.[2]?.channels ?? [],
        color: "#fab387",
      },
      {
        label: "Mobile — TBT Voucher (1.1.2.3)",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.children?.[3]?.channels ?? [],
        color: "#eba0ac",
      },
      {
        label: "Mobile — Evoucher On Demand",
        channels:
          DEEP_CANAL_HIERARCHY[1]?.children?.[0]?.children?.[1]?.children?.[4]?.channels ?? [],
        color: "#89dceb",
      },
    ],
  },
];

export function CanalComparePanel({
  dateFrom,
  dateTo,
  fetchSpecChannelStats,
}: {
  dateFrom: string;
  dateTo: string;
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>;
}) {
  const [activePresetId, setActivePresetId] = useState<string>("default");
  const currentPreset = LEVEL_PRESETS.find((p) => p.id === activePresetId) ?? LEVEL_PRESETS[0];
  const activeGroups = currentPreset.groups;

  const [selected, setSelected] = useState<Set<number>>(new Set([0, 1]));
  const [results, setResults] = useState<Array<{
    label: string;
    nombre: number;
    montant: number;
    activeCount: number;
    color: string;
  }> | null>(null);
  const [loading, setLoading] = useState(false);

  const toggle = (i: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) {
        if (next.size > 1) next.delete(i);
      } else {
        if (next.size < 4) next.add(i);
      }
      return next;
    });
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // Drop previous results immediately: they belong to another
    // selection / preset / period and must never linger on screen.
    setResults(null);
    const groups = [...selected].map((i) => activeGroups[i]).filter(Boolean);
    Promise.all(
      groups.map(async (g) => {
        const res = await fetchSpecChannelStats(g.channels, dateFrom, dateTo);
        const activeCount = res.rows.filter((r) => r.nombre > 0).length;
        return {
          label: g.label,
          nombre: res.total.nombre,
          montant: res.total.montant,
          activeCount,
          color: g.color ?? "#89b4fa",
        };
      }),
    )
      .then((r) => {
        if (!cancelled) setResults(r);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, activeGroups, dateFrom, dateTo, fetchSpecChannelStats]);

  const maxNombre = Math.max(...(results?.map((r) => r.nombre) ?? [1]), 1);
  const maxMontant = Math.max(...(results?.map((r) => r.montant) ?? [1]), 1);

  const metrics = [
    {
      key: "nombre" as const,
      label: "Transactions",
      fmt: fmtN,
      max: maxNombre,
      color: "bg-indigo-500",
    },
    {
      key: "montant" as const,
      label: "Montant (DT)",
      fmt: fmtAmount,
      max: maxMontant,
      color: "bg-emerald-500",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Preset level tabs */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-border/40">
        <span className="text-[10px] uppercase font-semibold text-muted-foreground mr-1">
          Échelon à comparer :
        </span>
        {LEVEL_PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            variant={activePresetId === p.id ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              setActivePresetId(p.id);
              setSelected(new Set([0, 1]));
            }}
            className={cn(
              "h-7 px-2.5 text-[11px]",
              activePresetId === p.id && "font-semibold shadow-xs",
            )}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {/* Canal selector */}
      <div className="flex flex-wrap items-center gap-2">
        {activeGroups.map((g, i) => {
          const sel = selected.has(i);
          return (
            <button
              key={g.label}
              type="button"
              onClick={() => toggle(i)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all duration-150",
                sel
                  ? "border-transparent text-background font-semibold"
                  : "border-border/60 text-muted-foreground hover:text-foreground hover:border-border",
              )}
              style={sel ? { backgroundColor: g.color } : undefined}
            >
              <div
                className="w-2 h-2 rounded-full flex-none"
                style={{ backgroundColor: sel ? "rgba(0,0,0,0.3)" : g.color }}
              />
              {g.label}
            </button>
          );
        })}
        <Badge variant="outline" className="ml-auto text-[10px] font-medium">
          {selected.size} / 4 sélectionnés
        </Badge>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Comparaison en cours…
        </div>
      )}

      {!loading && results && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Bar chart */}
          {results && (
            <div className="w-full min-w-0 rounded-xl border border-border/50 bg-muted/10 overflow-hidden">
              <div className="px-3 pt-2.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <BarChart2 className="w-3 h-3" /> Volume des transactions réussies
              </div>
              <EChart
                option={buildCanalCompareBarOption(results)}
                height={220}
                className="w-full"
              />
            </div>
          )}

          {/* Scorecard table */}
          <div className="rounded-xl border border-border/50 bg-muted/10 overflow-hidden">
            <div className="px-3 pt-2.5 pb-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              Tableau comparatif
            </div>
            <div className="divide-y divide-border/30">
              {metrics.map((met) => (
                <div key={met.key} className="px-3 py-2">
                  <div className="text-[10px] text-muted-foreground mb-1.5">{met.label}</div>
                  <div className="space-y-1.5">
                    {[...results]
                      .sort((a, b) => b[met.key] - a[met.key])
                      .map((r, rank) => (
                        <div key={r.label} className="flex items-center gap-2">
                          {rank === 0 && (
                            <span className="text-[9px] text-amber-600 dark:text-amber-400 font-bold w-3">
                              ▲
                            </span>
                          )}
                          {rank !== 0 && <span className="w-3" />}
                          <div
                            className="w-2 h-2 rounded-full flex-none"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-[11px] text-foreground truncate flex-1 min-w-0">
                            {r.label}
                          </span>
                          <span className="text-[11px] tabular-nums text-muted-foreground flex-none">
                            {met.fmt(r[met.key])}
                          </span>
                          <div className="w-16 h-1 bg-muted/60 rounded-full overflow-hidden flex-none">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(r[met.key] / met.max) * 100}%`,
                                backgroundColor: r.color,
                                opacity: 0.8,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
