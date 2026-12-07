"use client";

import { cn } from "@dn/ui";
import { Cpu, Gauge, HardDrive, Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

interface HardwareProfileSummary {
  totalRamGb: number;
  availableRamGb: number;
  cpuCores: number;
  cpuName: string;
  hasGpu: boolean;
  gpuName: string | null;
  gpuVramGb: number | null;
  backend: string;
  unifiedMemory: boolean;
}

interface ModelFitRecommendation {
  name: string;
  provider: string;
  parameterCount: string;
  bestQuant: string;
  fitLevel: string;
  runMode: string;
  estimatedTps: number;
  score: number;
  memoryRequiredGb: number;
  memoryAvailableGb: number;
  utilizationPct: number;
  effectiveContextLength: number;
  useCase: string;
}

interface ModelsFitBridge {
  getHardwareProfile?: () => Promise<HardwareProfileSummary>;
  recommendFit?: (useCase?: string, limit?: number) => Promise<ModelFitRecommendation[]>;
}

const USE_CASES = [
  { id: "coding", label: "SQL & Code" },
  { id: "reasoning", label: "Raisonnement" },
  { id: "chat", label: "Chat" },
  { id: "general", label: "Général" },
] as const;

export function HardwareModelFitCard() {
  const [hw, setHw] = useState<HardwareProfileSummary | null>(null);
  const [recs, setRecs] = useState<ModelFitRecommendation[]>([]);
  const [useCase, setUseCase] = useState<string>("coding");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const bridge = (window as Window & { electronModels?: ModelsFitBridge }).electronModels;
    if (!bridge?.getHardwareProfile || !bridge?.recommendFit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void Promise.all([bridge.getHardwareProfile(), bridge.recommendFit(useCase, 6)])
      .then(([profile, list]) => {
        if (!alive) return;
        setHw(profile);
        setRecs(list);
      })
      .catch(() => {
        if (!alive) return;
        setRecs([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [useCase]);

  if (!hw && !loading) return null;

  return (
    <div className="space-y-3">
      {hw && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <Cpu className="h-3.5 w-3.5 text-primary" />
            {hw.cpuName || "CPU"} ({hw.cpuCores} cœurs)
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <HardDrive className="h-3 w-3" />
            {hw.availableRamGb.toFixed(1)} / {hw.totalRamGb.toFixed(1)} Go RAM
          </span>
          <span className="text-muted-foreground">·</span>
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Gauge className="h-3 w-3" />
            {hw.hasGpu
              ? `${hw.gpuName ?? "GPU"} (${hw.gpuVramGb ? `${hw.gpuVramGb.toFixed(1)} Go` : hw.backend})`
              : `Backend ${hw.backend}`}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Recommandations matérielles (llmfit-core, 100 % hors ligne)
        </span>
        <div className="flex items-center gap-1">
          {USE_CASES.map((uc) => (
            <button
              key={uc.id}
              type="button"
              onClick={() => setUseCase(uc.id)}
              className={cn(
                "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
                useCase === uc.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {uc.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Analyse matérielle locale…
        </div>
      ) : recs.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucune recommandation disponible pour ce profil.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {recs.map((m) => (
            <div
              key={`${m.name}-${m.bestQuant}`}
              className="rounded-xl border border-border bg-card/50 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-foreground">{m.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {m.parameterCount} · {m.bestQuant} · {m.runMode}
                  </div>
                </div>
                <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  {m.score.toFixed(0)}/100
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>~{m.estimatedTps.toFixed(1)} tok/s</span>
                <span>
                  {m.memoryRequiredGb.toFixed(1)} Go ({m.fitLevel})
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
