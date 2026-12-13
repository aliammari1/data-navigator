"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useMascotHost } from "./mascot-host.js";

const FALLBACK_TOAST_HEIGHT_PX = 56;
const TOAST_CLEARANCE_PX = 16;
const MAX_TOAST_LIFT_PX = 220;
const LOW_QUALITY_THRESHOLD = 75;

/** Current dataset and period scope exposed to the Moudir mascot. */
export interface MascotScope {
  datasetId: string | null;
  datasetName: string | null;
  periodLabel: string | null;
  scopeLabel: string | null;
  datasets: Array<{ id: string; name: string }>;
  selectDataset: (id: string) => void;
}

/** Input describing the active dashboard screen context for Moudir prompts. */
export interface ScreenContextPromptInput {
  pathname: string | null;
  datasetName: string | null;
  periodLabel: string | null;
  activeFilters: Array<{ field: string; value: string }>;
}

/** Proactive anomaly nudge shown by the Moudir mascot when dataset quality is low. */
export interface MascotAnomalyNudge {
  id: string;
  title: string;
  prompt: string;
}

function matchesRoute(pathname: string | null, prefix: string): boolean {
  if (!pathname) {
    return false;
  }
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function matchesAnyRoute(pathname: string | null, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => matchesRoute(pathname, prefix));
}

function getPageLabel(pathname: string | null): string {
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/revenue", "/dashboard/revenue"])) {
    return "Revenu";
  }
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/canals", "/dashboard/channels"])) {
    return "Canaux";
  }
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/analysis", "/dashboard/analytics"])) {
    return "Analyse";
  }
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/grid", "/dashboard/data"])) {
    return "Données brutes";
  }
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/period", "/dashboard/period"])) {
    return "Période";
  }
  if (matchesRoute(pathname, "/dashboard/telecom-report/history")) {
    return "Historique";
  }
  if (matchesRoute(pathname, "/dashboard/telecom-report/config")) {
    return "Configuration";
  }
  if (matchesRoute(pathname, "/dashboard/telecom-report/overview")) {
    return "Vue d'ensemble";
  }
  if (
    matchesAnyRoute(pathname, ["/dashboard/upload", "/dashboard/folders", "/dashboard/catalog"])
  ) {
    return "Catalogue";
  }
  if (matchesRoute(pathname, "/dashboard/moudir")) {
    return "Moudir";
  }
  return "Vue d'ensemble";
}

function isToastVisible(element: Element): boolean {
  if (
    element.getAttribute("data-removed") === "true" ||
    element.getAttribute("aria-hidden") === "true"
  ) {
    return false;
  }
  if (
    element instanceof HTMLElement &&
    (element.hidden || element.style.display === "none" || element.style.visibility === "hidden")
  ) {
    return false;
  }
  return true;
}

function measureToastLift(): number {
  if (typeof document === "undefined") {
    return 0;
  }
  const toasts = document.querySelectorAll("[data-sonner-toast]");
  let visibleCount = 0;
  let totalHeight = 0;

  for (const toast of toasts) {
    if (!isToastVisible(toast)) {
      continue;
    }
    visibleCount += 1;
    const height = toast.getBoundingClientRect().height;
    totalHeight += height > 0 ? height : FALLBACK_TOAST_HEIGHT_PX;
  }

  if (visibleCount === 0) {
    return 0;
  }

  return -Math.min(MAX_TOAST_LIFT_PX, Math.round(totalHeight + TOAST_CLEARANCE_PX));
}

/**
 * Observes visible Sonner toasts and returns a negative vertical offset (in pixels)
 * so the mascot lifts clear of bottom-right notifications.
 */
export function useToastAvoidance(options: {
  enabled: boolean;
  side: "left" | "right";
  inLowerHalf: boolean;
}): number {
  const { enabled, side, inLowerHalf } = options;
  const active = enabled && side === "right" && inLowerHalf;
  const [lift, setLift] = useState<number>(() => (active ? measureToastLift() : 0));

  useEffect(() => {
    if (!active || typeof document === "undefined") {
      setLift(0);
      return;
    }

    const updateLift = () => {
      setLift(measureToastLift());
    };

    updateLift();

    if (typeof MutationObserver === "undefined") {
      return;
    }

    const observer = new MutationObserver(updateLift);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [active]);

  return active ? lift : 0;
}

/**
 * Returns the active dataset, formatted telecom period label, combined scope label,
 * and dataset switcher callback for the Moudir mascot.
 */
export function useMascotScope(): MascotScope {
  const host = useMascotHost();
  const { datasets, activeDatasetId, setActiveDataset } = host.useDatasets();
  const periodLabel = host.usePeriodLabel();

  const activeDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === activeDatasetId) ?? null,
    [datasets, activeDatasetId],
  );

  const datasetId = activeDataset?.id ?? null;
  const datasetName = activeDataset?.name ?? null;

  const scopeLabel = useMemo(() => {
    const joined = [datasetName, periodLabel].filter(Boolean).join(" · ");
    return joined || null;
  }, [datasetName, periodLabel]);

  const datasetItems = useMemo(
    () => datasets.map((dataset) => ({ id: dataset.id, name: dataset.name })),
    [datasets],
  );

  const selectDataset = useCallback(
    (id: string) => {
      setActiveDataset(id);
    },
    [setActiveDataset],
  );

  return {
    datasetId,
    datasetName,
    periodLabel,
    scopeLabel,
    datasets: datasetItems,
    selectDataset,
  };
}

/**
 * Builds a concise French prompt describing the current dashboard page, active dataset,
 * period, and filters so Moudir can explain what is on screen and surface anomalies.
 */
export function buildScreenContextPrompt(input: ScreenContextPromptInput): string {
  const pageLabel = getPageLabel(input.pathname);
  const parts: string[] = [`Page « ${pageLabel} »`];

  if (input.datasetName) {
    parts.push(`jeu de données « ${input.datasetName} »`);
  }

  if (input.periodLabel) {
    parts.push(`période ${input.periodLabel}`);
  }

  if (input.activeFilters.length > 0) {
    const formattedFilters = input.activeFilters
      .map((filter) => `${filter.field} = ${filter.value}`)
      .join(", ");
    parts.push(`filtres actifs : ${formattedFilters}`);
  }

  return `Contexte actuel : ${parts.join(" ; ")}. Explique ce qui est actuellement affiché à l'écran et mets en évidence les points clés ainsi que les anomalies éventuelles.`;
}

/**
 * Watches the active dataset's quality score and surfaces a dismissible low-quality
 * nudge when the score falls below 75%.
 */
export function useAnomalyNudge(options: { enabled: boolean }): {
  anomaly: MascotAnomalyNudge | null;
  dismiss: () => void;
} {
  const { enabled } = options;
  const { datasets, activeDatasetId } = useMascotHost().useDatasets();
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  const activeDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === activeDatasetId) ?? null,
    [datasets, activeDatasetId],
  );

  const anomaly = useMemo<MascotAnomalyNudge | null>(() => {
    if (!enabled || !activeDataset) {
      return null;
    }
    if (
      typeof activeDataset.qualityScore !== "number" ||
      activeDataset.qualityScore >= LOW_QUALITY_THRESHOLD
    ) {
      return null;
    }
    if (dismissedIds.has(activeDataset.id)) {
      return null;
    }

    const roundedScore = Math.round(activeDataset.qualityScore);
    return {
      id: activeDataset.id,
      title: `Qualité faible (${roundedScore}%) — analyser ?`,
      prompt: `Analyse les problèmes de qualité du jeu de données "${activeDataset.name}" (score ${roundedScore}%) : valeurs manquantes, anomalies et colonnes à vérifier.`,
    };
  }, [enabled, activeDataset, dismissedIds]);

  const activeId = activeDataset?.id ?? null;

  const dismiss = useCallback(() => {
    if (!activeId) {
      return;
    }
    setDismissedIds((prev) => {
      if (prev.has(activeId)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(activeId);
      return next;
    });
  }, [activeId]);

  return { anomaly, dismiss };
}
