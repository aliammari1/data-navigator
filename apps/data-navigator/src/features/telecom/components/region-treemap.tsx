"use client";

import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronRight,
  Globe2,
  Info,
  MapPin,
  Search,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export type TreemapMetric = "volume" | "failureRate" | "amount";

export interface RegionTreemapProps {
  regions: Types.RegionRow[];
  onSelectRegion?: (region: string | null) => void;
  selectedRegion?: string | null;
  className?: string;
}

export function RegionTreemap({
  regions,
  onSelectRegion,
  selectedRegion: externalSelectedRegion,
  className,
}: RegionTreemapProps) {
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const [metric, setMetric] = useState<TreemapMetric>("volume");
  const [searchQuery, setSearchQuery] = useState("");

  const activeSelected = externalSelectedRegion ?? internalSelected;

  const handleSelect = (reg: string | null) => {
    setInternalSelected(reg);
    onSelectRegion?.(reg);
  };

  // Process region statistics
  const enrichedRegions = useMemo(() => {
    return regions.map((r) => {
      const total = r.total || 0;
      const success = r.success || 0;
      const failures = Math.max(0, total - success);
      const successRate = total > 0 ? (success / total) * 100 : 0;
      const failureRate = total > 0 ? (failures / total) * 100 : 0;
      const amount = r.amount || 0;

      let health: "optimal" | "warning" | "critical" = "optimal";
      if (failureRate > 7) {
        health = "critical";
      } else if (failureRate >= 3) {
        health = "warning";
      }

      return {
        region: r.region || "Inconnu",
        total,
        success,
        failures,
        successRate,
        failureRate,
        amount,
        avgAmount: total > 0 ? amount / total : 0,
        health,
      };
    });
  }, [regions]);

  const totalNationalVolume = useMemo(
    () => enrichedRegions.reduce((sum, r) => sum + r.total, 0),
    [enrichedRegions],
  );

  const totalNationalAmount = useMemo(
    () => enrichedRegions.reduce((sum, r) => sum + r.amount, 0),
    [enrichedRegions],
  );

  const filteredRegions = useMemo(() => {
    let list = enrichedRegions;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((r) => r.region.toLowerCase().includes(q));
    }

    return [...list].sort((a, b) => {
      if (metric === "volume") return b.total - a.total;
      if (metric === "failureRate") return b.failureRate - a.failureRate;
      return b.amount - a.amount;
    });
  }, [enrichedRegions, searchQuery, metric]);

  const topCriticalRegion = useMemo(() => {
    const criticals = [...enrichedRegions]
      .filter((r) => r.total >= 10)
      .sort((a, b) => b.failureRate - a.failureRate);
    return criticals[0] ?? null;
  }, [enrichedRegions]);

  const topVolumeRegion = useMemo(() => {
    const list = [...enrichedRegions].sort((a, b) => b.total - a.total);
    return list[0] ?? null;
  }, [enrichedRegions]);

  const selectedRegionData = useMemo(() => {
    if (!activeSelected) return null;
    return enrichedRegions.find((r) => r.region === activeSelected) ?? null;
  }, [enrichedRegions, activeSelected]);

  return (
    <div
      data-testid="region-treemap-container"
      className={cn(
        "rounded-xl border border-border/70 bg-card p-4 space-y-4 shadow-2xs",
        className,
      )}
    >
      {/* Top Header & Metrics Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Globe2 className="size-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              Cartographie Régionale & Détection d'Anomalies
              <Badge variant="outline" className="text-[10px] font-mono">
                {enrichedRegions.length} gouvernorats
              </Badge>
            </h3>
            <p className="text-xs text-muted-foreground">
              Répartition territoriale des transactions et points de friction réseau.
            </p>
          </div>
        </div>

        {/* Metric Switcher */}
        <div
          data-testid="treemap-metric-selector"
          className="flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 p-0.5 text-xs"
        >
          <button
            type="button"
            data-testid="metric-volume"
            onClick={() => setMetric("volume")}
            className={cn(
              "px-2.5 py-1 rounded-md font-medium transition-colors",
              metric === "volume"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Volume
          </button>
          <button
            type="button"
            data-testid="metric-failure"
            onClick={() => setMetric("failureRate")}
            className={cn(
              "px-2.5 py-1 rounded-md font-medium transition-colors",
              metric === "failureRate"
                ? "bg-background text-rose-600 dark:text-rose-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Taux d'échec (%)
          </button>
          <button
            type="button"
            data-testid="metric-amount"
            onClick={() => setMetric("amount")}
            className={cn(
              "px-2.5 py-1 rounded-md font-medium transition-colors",
              metric === "amount"
                ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Chiffre d'Affaires
          </button>
        </div>
      </div>

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
        <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
            Volume National Régionalisé
          </span>
          <div className="text-sm font-bold text-foreground tabular-nums mt-0.5">
            {fmtN(totalNationalVolume)} tx
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
            Top Pôle Régional
          </span>
          <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 truncate mt-0.5">
            {topVolumeRegion?.region || "—"} ({fmtN(topVolumeRegion?.total || 0)})
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
            Alerte Taux d'Échec Max
          </span>
          <div
            className={cn(
              "text-sm font-bold truncate mt-0.5",
              (topCriticalRegion?.failureRate || 0) > 5
                ? "text-rose-600 dark:text-rose-400"
                : "text-amber-600 dark:text-amber-400",
            )}
          >
            {topCriticalRegion?.region || "—"} ({fmtPct(topCriticalRegion?.failureRate || 0)})
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
            Chiffre d'Affaires Global
          </span>
          <div className="text-sm font-bold text-foreground font-mono mt-0.5">
            {fmtAmount(totalNationalAmount)}
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
        <Input
          data-testid="treemap-search-input"
          placeholder="Rechercher un gouvernorat (ex: Tunis, Sfax, Sousse, Bizerte)…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-8 pl-8 text-xs bg-background"
        />
      </div>

      {/* Treemap Tiles Grid */}
      {filteredRegions.length === 0 ? (
        <div
          data-testid="region-treemap-empty"
          className="py-12 text-center text-xs text-muted-foreground border border-dashed rounded-lg"
        >
          <MapPin className="mx-auto mb-2 size-6 text-muted-foreground/40" />
          <p>Aucun gouvernorat trouvé pour ces critères.</p>
        </div>
      ) : (
        <div
          data-testid="treemap-tiles-container"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
        >
          {filteredRegions.map((r) => {
            const isSelected = activeSelected === r.region;
            const volumeShare = totalNationalVolume > 0 ? (r.total / totalNationalVolume) * 100 : 0;

            return (
              <div
                key={r.region}
                data-testid={`region-tile-${r.region}`}
                onClick={() => handleSelect(isSelected ? null : r.region)}
                className={cn(
                  "cursor-pointer rounded-lg border p-3 transition-all relative overflow-hidden group",
                  isSelected
                    ? "border-primary ring-2 ring-primary/30 bg-primary/5 shadow-xs"
                    : r.health === "critical"
                      ? "border-rose-500/40 bg-rose-500/5 hover:bg-rose-500/10"
                      : r.health === "warning"
                        ? "border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10"
                        : "border-border/70 bg-card hover:bg-muted/40",
                )}
              >
                {/* Health color bar indicator on top */}
                <div
                  className={cn(
                    "absolute top-0 left-0 right-0 h-1",
                    r.health === "critical"
                      ? "bg-rose-500"
                      : r.health === "warning"
                        ? "bg-amber-500"
                        : "bg-emerald-500",
                  )}
                />

                <div className="flex items-center justify-between mt-0.5">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-primary" />
                    <span className="font-semibold text-xs text-foreground">{r.region}</span>
                  </div>

                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[9px] font-medium px-1.5 py-0.2",
                      r.health === "critical"
                        ? "bg-rose-500/10 text-rose-600 border-rose-500/20 dark:text-rose-400"
                        : r.health === "warning"
                          ? "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400"
                          : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
                    )}
                  >
                    {r.health === "critical"
                      ? "Alerte Échec"
                      : r.health === "warning"
                        ? "Vigilance"
                        : "Optimal"}
                  </Badge>
                </div>

                {/* Main Stats */}
                <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-border/40 text-[11px]">
                  <div>
                    <span className="text-muted-foreground text-[10px]">Volume :</span>
                    <div className="font-semibold tabular-nums text-foreground">
                      {fmtN(r.total)} tx
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px]">Réussite :</span>
                    <div
                      className={cn(
                        "font-semibold tabular-nums",
                        r.successRate >= 95
                          ? "text-emerald-600 dark:text-emerald-400"
                          : r.successRate >= 90
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400",
                      )}
                    >
                      {fmtPct(r.successRate)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px]">Échecs :</span>
                    <div className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {fmtN(r.failures)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[10px]">Part Nationale :</span>
                    <div className="font-medium tabular-nums text-muted-foreground">
                      {fmtPct(volumeShare)}
                    </div>
                  </div>
                </div>

                {/* Progress bar of health */}
                <div className="mt-2.5">
                  <div className="flex items-center justify-between text-[9px] text-muted-foreground mb-1">
                    <span>Performance Réseau</span>
                    <span className="tabular-nums font-mono">{fmtAmount(r.amount)}</span>
                  </div>
                  <Progress
                    value={r.successRate}
                    className="h-1 bg-rose-500/20 [&>div]:bg-emerald-500"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* In-depth Regional Diagnostic Drawer / Card */}
      {selectedRegionData && (
        <div
          data-testid="region-detail-drawer"
          className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-3 mt-3 animate-in fade-in-50"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-primary" />
              <h4 className="text-sm font-bold text-foreground">
                Diagnostic Approfondi : {selectedRegionData.region}
              </h4>
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px]",
                  selectedRegionData.health === "critical"
                    ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                    : selectedRegionData.health === "warning"
                      ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                      : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
                )}
              >
                Statut : {selectedRegionData.health}
              </Badge>
            </div>
            <Button
              size="sm"
              variant="ghost"
              data-testid="region-detail-close"
              onClick={() => handleSelect(null)}
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg bg-background p-2.5 border border-border/50">
              <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                Transactions Validées
              </span>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {fmtN(selectedRegionData.success)}
              </div>
            </div>

            <div className="rounded-lg bg-background p-2.5 border border-border/50">
              <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                Déclins & Échecs
              </span>
              <div className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {fmtN(selectedRegionData.failures)}
              </div>
            </div>

            <div className="rounded-lg bg-background p-2.5 border border-border/50">
              <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                Montant Total
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-0.5">
                {fmtAmount(selectedRegionData.amount)}
              </div>
            </div>

            <div className="rounded-lg bg-background p-2.5 border border-border/50">
              <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                Panier Moyen
              </span>
              <div className="text-sm font-bold font-mono text-foreground mt-0.5">
                {fmtAmount(selectedRegionData.avgAmount)}
              </div>
            </div>
          </div>

          {/* Operational Recommendation */}
          <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-background/90 p-3 text-xs">
            <Info className="size-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">
                Recommandation Opérationnelle Réseau :
              </span>
              <p>
                {selectedRegionData.health === "critical"
                  ? `Forte concentration d'échecs (${fmtPct(selectedRegionData.failureRate)}) détectée sur ${selectedRegionData.region}. Vérifier en priorité les passerelles USSD locales et les commutateurs SMSC régionaux.`
                  : selectedRegionData.health === "warning"
                    ? `Fluctuation modérée du taux d'échec sur ${selectedRegionData.region}. Mettre sous surveillance rapprochée lors des heures de pointe.`
                    : `Excellente stabilité réseau sur ${selectedRegionData.region} avec un taux de réussite optimal (${fmtPct(selectedRegionData.successRate)}).`}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
