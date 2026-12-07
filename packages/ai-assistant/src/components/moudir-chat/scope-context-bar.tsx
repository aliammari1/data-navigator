"use client";

import { cn } from "@dn/ui/utils";
import { friendlyDatasetName } from "@dn/visualization";
import {
  AlertTriangle,
  Calendar,
  Database,
  Filter,
  GitCompare,
  Layers,
  MousePointerClick,
  RefreshCw,
  X,
} from "lucide-react";
import { useCallback, useMemo } from "react";
import { type PendingChartSelection, useMoudirChatStore } from "../../client/moudir-chat-store";
import type { ComparisonRule, OperationalScope } from "../../index";
import { setActiveDataset, useActiveDatasetId, useDatasets } from "../ui-hooks";

const COMPARISON_CYCLE: readonly ComparisonRule[] = [
  "none",
  "previous-day",
  "previous-period",
  "same-day-last-week",
];

const COMPARISON_LABELS: Record<ComparisonRule, string> = {
  none: "Sans comparaison",
  "previous-day": "Veille (J-1)",
  "previous-period": "Période précédente",
  "same-day-last-week": "Semaine précédente (J-7)",
  custom: "Comparaison personnalisée",
};

const SELECTION_ACTION_LABELS: Record<PendingChartSelection["action"], string> = {
  comparer: "Comparer",
  decomposer: "Décomposer",
  expliquer: "Expliquer",
  "voir-calcul": "Voir le calcul",
};

const CHIP_BASE =
  "inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border/70 bg-muted/60 px-2.5 py-1 text-xs text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Compact, keyboard-accessible editable scope bar rendered above the Moudir
 * composer. Surfaces the active dataset, period, comparison rule, population
 * or metric variants, removable filters, and any staged chart selection.
 */
export function ScopeContextBar() {
  const activeId = useMoudirChatStore((s) => s.activeId);
  const conversationScope = useMoudirChatStore((s) => s.conversationScope);
  const scopeStatus = useMoudirChatStore((s) => s.scopeStatus);
  const pendingSelection = useMoudirChatStore((s) => s.pendingSelection);
  const activeFilters = useMoudirChatStore((s) => s.activeFilters);
  const setPendingSelection = useMoudirChatStore((s) => s.setPendingSelection);
  const loadConversationScope = useMoudirChatStore((s) => s.loadConversationScope);
  const setConversationScope = useMoudirChatStore((s) => s.setConversationScope);
  const removeFilter = useMoudirChatStore((s) => s.removeFilter);

  const datasets = useDatasets();
  const activeDatasetId = useActiveDatasetId();

  const resolvedDatasetId = conversationScope?.datasetId || activeDatasetId || null;
  const resolvedDataset = useMemo(
    () => datasets.find((d) => d.id === resolvedDatasetId) ?? null,
    [datasets, resolvedDatasetId],
  );

  const datasetLabel = resolvedDataset
    ? friendlyDatasetName(resolvedDataset)
    : resolvedDatasetId || "Aucune source";
  const isSourceUnavailable = !resolvedDataset && !resolvedDatasetId;

  const periodText = useMemo(() => {
    const period = conversationScope?.period;
    if (period?.start && period?.end) {
      const tz = period.timezone ? ` (${period.timezone})` : "";
      return `${period.start} → ${period.end}${tz}`;
    }
    return "Période libre";
  }, [conversationScope?.period]);

  const comparisonRule: ComparisonRule = conversationScope?.comparison?.rule ?? "none";
  const comparisonLabel = COMPARISON_LABELS[comparisonRule];

  const metricVariantEntries = useMemo(() => {
    if (!conversationScope?.metricVariants) {
      return [];
    }
    return Object.entries(conversationScope.metricVariants).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[1].trim().length > 0,
    );
  }, [conversationScope?.metricVariants]);

  const applyScopePatch = useCallback(
    (patch: Partial<OperationalScope>) => {
      if (activeId) {
        void setConversationScope(activeId, patch);
        return;
      }
      useMoudirChatStore.setState((s) => ({
        conversationScope: {
          v: 1,
          datasetId: patch.datasetId ?? s.conversationScope?.datasetId ?? activeDatasetId ?? "",
          datasetGeneration:
            patch.datasetGeneration ?? s.conversationScope?.datasetGeneration ?? "",
          period: patch.period ??
            s.conversationScope?.period ?? { start: "", end: "", timezone: "Africa/Tunis" },
          comparison: patch.comparison ?? s.conversationScope?.comparison ?? { rule: "none" },
          population: patch.population ?? s.conversationScope?.population ?? "",
          filters: patch.filters ?? s.conversationScope?.filters ?? [],
          specFingerprint: patch.specFingerprint ?? s.conversationScope?.specFingerprint ?? "",
          metricVariants:
            "metricVariants" in patch ? patch.metricVariants : s.conversationScope?.metricVariants,
        },
      }));
    },
    [activeId, activeDatasetId, setConversationScope],
  );

  const handleCycleDataset = useCallback(() => {
    if (datasets.length === 0) {
      return;
    }
    const currentIndex = datasets.findIndex((d) => d.id === resolvedDatasetId);
    const nextDataset = datasets[(currentIndex + 1) % datasets.length];
    if (!nextDataset) {
      return;
    }
    setActiveDataset(nextDataset.id);
    applyScopePatch({ datasetId: nextDataset.id });
  }, [datasets, resolvedDatasetId, applyScopePatch]);

  const handleCycleComparison = useCallback(() => {
    const idx = COMPARISON_CYCLE.indexOf(comparisonRule);
    const nextRule = COMPARISON_CYCLE[(idx + 1) % COMPARISON_CYCLE.length];
    applyScopePatch({ comparison: { rule: nextRule } });
  }, [comparisonRule, applyScopePatch]);

  const handleRemoveScopeFilter = useCallback(
    (dimensionId: string) => {
      const remaining = (conversationScope?.filters ?? []).filter(
        (f) => f.dimensionId !== dimensionId,
      );
      applyScopePatch({ filters: remaining });
    },
    [conversationScope?.filters, applyScopePatch],
  );

  const handleRefreshConflict = useCallback(() => {
    if (activeId) {
      void loadConversationScope(activeId);
    }
  }, [activeId, loadConversationScope]);

  const scopeFilters = conversationScope?.filters ?? [];
  const population = conversationScope?.population?.trim() ?? "";

  return (
    <div
      data-testid="moudir-scope-context-bar"
      aria-label="Périmètre d'analyse actif"
      className="flex flex-col gap-1.5 px-1"
    >
      {scopeStatus === "conflict" ? (
        <div
          role="alert"
          data-testid="scope-conflict-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-foreground"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle
              aria-hidden
              className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
            />
            <span>Le périmètre a été modifié ailleurs. Actualisez avant de continuer.</span>
          </span>
          <button
            type="button"
            onClick={handleRefreshConflict}
            aria-label="Actualiser le périmètre"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border/70 bg-background px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RefreshCw aria-hidden className="size-3" />
            <span>Actualiser</span>
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleCycleDataset}
          disabled={datasets.length === 0}
          data-testid="scope-dataset-chip"
          data-unavailable={isSourceUnavailable ? "true" : "false"}
          aria-label={
            isSourceUnavailable
              ? "Source de données : Aucune source (indisponible)"
              : `Source de données : ${datasetLabel}`
          }
          title={
            isSourceUnavailable
              ? "Aucune source chargée — importez ou ouvrez un jeu de données"
              : datasets.length > 1
                ? "Cliquer pour changer de jeu de données"
                : datasetLabel
          }
          className={cn(
            CHIP_BASE,
            isSourceUnavailable
              ? "border-dashed bg-muted/40 text-muted-foreground"
              : "cursor-pointer font-medium",
            datasets.length === 0 && "cursor-default opacity-80",
          )}
        >
          <Database aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          <span className="max-w-[180px] truncate">{datasetLabel}</span>
          {isSourceUnavailable && scopeStatus === "unavailable" ? (
            <span className="text-[10px] text-muted-foreground">(indisponible)</span>
          ) : null}
        </button>

        <button
          type="button"
          data-testid="scope-period-chip"
          aria-label={`Période : ${periodText}`}
          title={periodText}
          className={cn(CHIP_BASE, !conversationScope?.period?.start && "text-muted-foreground")}
        >
          <Calendar aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          <span className="max-w-[240px] truncate">{periodText}</span>
        </button>

        <button
          type="button"
          onClick={handleCycleComparison}
          data-testid="scope-comparison-chip"
          aria-label={`Comparaison : ${comparisonLabel}`}
          title="Cliquer pour changer la règle de comparaison"
          className={cn(
            CHIP_BASE,
            "cursor-pointer",
            comparisonRule === "none" && "text-muted-foreground",
          )}
        >
          <GitCompare aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          <span>{comparisonLabel}</span>
        </button>

        {population ? (
          <span
            data-testid="scope-population-chip"
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/60 px-2.5 py-1 text-xs text-foreground"
          >
            <Layers aria-hidden className="size-3 shrink-0 text-muted-foreground" />
            <span className="max-w-[160px] truncate">{population}</span>
          </span>
        ) : null}

        {metricVariantEntries.map(([metricId, variant]) => (
          <span
            key={`${metricId}:${variant}`}
            data-testid={`scope-variant-chip-${metricId}`}
            className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/60 px-2.5 py-1 text-xs text-foreground"
          >
            <span className="text-muted-foreground">{metricId}</span>
            <span className="font-medium">{variant}</span>
          </span>
        ))}

        {scopeFilters.map((filter) => {
          const opSymbol = filter.op === "not-in" ? "≠" : "=";
          const summary = `${filter.dimensionId} ${opSymbol} ${filter.values.join(", ")}`;
          return (
            <span
              key={`scope-filter:${filter.dimensionId}`}
              data-testid={`scope-filter-chip-${filter.dimensionId}`}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/60 py-0.5 pr-1 pl-2.5 text-xs text-foreground"
            >
              <Filter aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              <span className="max-w-[180px] truncate">{summary}</span>
              <button
                type="button"
                onClick={() => handleRemoveScopeFilter(filter.dimensionId)}
                aria-label={`Retirer le filtre ${filter.dimensionId}`}
                className="cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden className="size-3" />
              </button>
            </span>
          );
        })}

        {activeFilters.map((filter) => {
          const label = filter.label ?? filter.field;
          return (
            <span
              key={`active-filter:${filter.field}`}
              data-testid={`active-filter-chip-${filter.field}`}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/60 py-0.5 pr-1 pl-2.5 text-xs text-foreground"
            >
              <Filter aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              <span className="max-w-[180px] truncate">
                {label} = {String(filter.value)}
              </span>
              <button
                type="button"
                onClick={() => removeFilter(filter.field)}
                aria-label={`Retirer le filtre ${label}`}
                className="cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden className="size-3" />
              </button>
            </span>
          );
        })}

        {pendingSelection ? (
          <span
            data-testid="scope-selection-chip"
            className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 py-0.5 pr-1 pl-2.5 text-xs font-medium text-foreground"
          >
            <MousePointerClick aria-hidden className="size-3 shrink-0 text-primary" />
            <span className="max-w-[220px] truncate">
              {SELECTION_ACTION_LABELS[pendingSelection.action]} · {pendingSelection.fieldId} :{" "}
              {pendingSelection.value}
            </span>
            <button
              type="button"
              onClick={() => setPendingSelection(null)}
              aria-label={`Retirer la sélection ${pendingSelection.fieldId} ${pendingSelection.value}`}
              className="cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-primary/20 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden className="size-3" />
            </button>
          </span>
        ) : null}
      </div>
    </div>
  );
}
