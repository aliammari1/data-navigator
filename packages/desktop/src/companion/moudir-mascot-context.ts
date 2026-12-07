"use client";

import { useEffect, useRef, useState } from "react";
import { useMascotHost } from "./mascot-host.js";

/** A quick prompt suggestion shown by the Moudir mascot for the active route. */
export interface MascotSuggestion {
  label: string;
  prompt: string;
}

/** Options controlling when the Moudir mascot automatically tucks out of the way. */
export interface AutoTuckOptions {
  enabled: boolean;
  hovered: boolean;
  open: boolean;
  dragging: boolean;
  pathname: string | null;
}

const SCROLL_UNTUCK_DELAY_MS = 2200;

const DENSE_DATA_ROUTES = [
  "/dashboard/telecom-report/grid",
  "/dashboard/telecom-report/analysis",
  "/dashboard/telecom-report/revenue",
  "/dashboard/telecom-report/canals",
  "/dashboard/telecom-report/period",
  "/dashboard/telecom-report/history",
  "/dashboard/data",
  "/dashboard/analytics",
  "/dashboard/revenue",
  "/dashboard/channels",
] as const;

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function matchesRoute(pathname: string | null, prefix: string): boolean {
  if (!pathname) {
    return false;
  }
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function matchesAnyRoute(pathname: string | null, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => matchesRoute(pathname, prefix));
}

function isDenseDataRoute(pathname: string | null): boolean {
  return DENSE_DATA_ROUTES.some((route) => matchesRoute(pathname, route));
}

function isEditableElement(element: Element | null): boolean {
  if (!element) {
    return false;
  }
  if (EDITABLE_TAGS.has(element.tagName.toUpperCase())) {
    return true;
  }
  if (element instanceof HTMLElement && element.isContentEditable) {
    return true;
  }
  const contentEditable = element.getAttribute("contenteditable");
  return contentEditable === "true" || contentEditable === "";
}

/**
 * Returns tailored French telecom analytics prompt suggestions for the current dashboard route.
 */
export function getPageSuggestions(pathname: string | null): MascotSuggestion[] {
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/revenue", "/dashboard/revenue"])) {
    return [
      {
        label: "Expliquer les écarts de revenu",
        prompt:
          "Explique les principaux écarts de revenu sur la période affichée et les familles qui y contribuent le plus.",
      },
      {
        label: "Comparer Revenu vs Non-Revenu",
        prompt:
          "Compare la part Revenu et Non-Revenu en volume et en montant, et signale tout déséquilibre notable.",
      },
    ];
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/canals", "/dashboard/channels"])) {
    return [
      {
        label: "Quels canaux performent le mieux ?",
        prompt:
          "Quels canaux de recharge et de vente performent le mieux en volume, montant réussi et taux de réussite ?",
      },
      {
        label: "Identifier les canaux en baisse",
        prompt:
          "Identifie les canaux en baisse ou présentant une dégradation du taux de réussite, avec les causes probables.",
      },
    ];
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/analysis", "/dashboard/analytics"])) {
    return [
      {
        label: "Quelles sont les principales erreurs ?",
        prompt:
          "Quelles sont les principales erreurs et motifs d'échec observés, classés par impact sur le volume et le montant ?",
      },
      {
        label: "Repérer les anomalies par opérateur",
        prompt:
          "Repère les anomalies par opérateur ou segment dans les analyses actuelles et indique les points à investiguer.",
      },
    ];
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/grid", "/dashboard/data"])) {
    return [
      {
        label: "Vérifier la qualité des données",
        prompt:
          "Vérifie la qualité des données du jeu actif : valeurs manquantes, doublons potentiels et anomalies de format.",
      },
      {
        label: "Résumer les colonnes et volumes",
        prompt:
          "Résume les colonnes clés, le volume de lignes et les distributions principales du jeu de données affiché.",
      },
    ];
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/period", "/dashboard/period"])) {
    return [
      {
        label: "Comparer cette période à la précédente",
        prompt:
          "Compare cette période à la période précédente sur le volume, le montant réussi et le taux de réussite.",
      },
      {
        label: "Identifier les heures de pointe",
        prompt:
          "Identifie les heures de pointe, les creux d'activité et les variations notables sur la période sélectionnée.",
      },
    ];
  }

  if (matchesRoute(pathname, "/dashboard/telecom-report/history")) {
    return [
      {
        label: "Comparer les derniers rapports",
        prompt:
          "Compare les derniers rapports disponibles dans l'historique et mets en avant les évolutions majeures.",
      },
      {
        label: "Repérer les tendances sur l'historique",
        prompt:
          "Repère les tendances de fond et les ruptures inhabituelles sur l'ensemble de l'historique disponible.",
      },
    ];
  }

  if (matchesRoute(pathname, "/dashboard/telecom-report/config")) {
    return [
      {
        label: "Expliquer les règles de classification",
        prompt:
          "Explique les règles de classification Revenu / Non-Revenu et les familles configurées pour le rapport télécom.",
      },
      {
        label: "Vérifier la configuration active",
        prompt:
          "Vérifie la configuration active du rapport télécom et signale les paramètres ou seuils à ajuster.",
      },
    ];
  }

  if (
    matchesAnyRoute(pathname, ["/dashboard/upload", "/dashboard/folders", "/dashboard/catalog"])
  ) {
    return [
      {
        label: "Analyser le dernier jeu de données",
        prompt:
          "Analyse le dernier jeu de données importé : couverture, volume de transactions et premiers indicateurs clés.",
      },
      {
        label: "Vérifier la compatibilité des colonnes",
        prompt:
          "Vérifie la compatibilité des colonnes importées avec le schéma télécom attendu et signale tout champ manquant.",
      },
    ];
  }

  return [
    {
      label: "Résumer la journée pour moi",
      prompt:
        "Fais-moi un résumé simple de la journée : volume, montant réussi et taux de réussite, avec les points marquants.",
    },
    {
      label: "Identifier les anomalies du jour",
      prompt:
        "Identifie les anomalies du jour sur le volume, les échecs et les montants, et propose les vérifications prioritaires.",
    },
  ];
}

/**
 * Returns a tailored French summary prompt for the current dashboard route.
 */
export function getPageSummaryPrompt(pathname: string | null): string {
  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/revenue", "/dashboard/revenue"])) {
    return "Fais-moi une synthèse claire de la page Revenu : répartition Revenu vs Non-Revenu, montants clés et principaux écarts à retenir.";
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/canals", "/dashboard/channels"])) {
    return "Fais-moi une synthèse de la performance des canaux : meilleurs canaux, canaux en retrait et évolutions du taux de réussite.";
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/analysis", "/dashboard/analytics"])) {
    return "Fais-moi une synthèse des analyses : principales erreurs, anomalies par opérateur et tendances marquantes à suivre.";
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/grid", "/dashboard/data"])) {
    return "Fais-moi une synthèse de l'explorateur de données : structure des colonnes, volumes et état global de la qualité des données.";
  }

  if (matchesAnyRoute(pathname, ["/dashboard/telecom-report/period", "/dashboard/period"])) {
    return "Fais-moi une synthèse de l'analyse par période : comparaison avec la période précédente, heures de pointe et variations notables.";
  }

  if (matchesRoute(pathname, "/dashboard/telecom-report/history")) {
    return "Fais-moi une synthèse de l'historique des rapports : évolutions récentes, tendances de fond et écarts notables entre périodes.";
  }

  if (matchesRoute(pathname, "/dashboard/telecom-report/config")) {
    return "Fais-moi une synthèse de la configuration du rapport télécom : règles actives, seuils et points à vérifier.";
  }

  if (
    matchesAnyRoute(pathname, ["/dashboard/upload", "/dashboard/folders", "/dashboard/catalog"])
  ) {
    return "Fais-moi une synthèse des jeux de données disponibles : dernier import, couverture et compatibilité des colonnes.";
  }

  return "Fais-moi un résumé simple de la journée : volume, montant réussi et taux de réussite, avec les points marquants.";
}

/**
 * Automatically tucks the Moudir mascot away when the user is typing in a form field
 * or actively scrolling through dense data routes.
 */
export function useAutoTuck(options: AutoTuckOptions): boolean {
  const { enabled, hovered, open, dragging, pathname } = options;
  const [isEditing, setIsEditing] = useState<boolean>(() => {
    if (!enabled || typeof document === "undefined") {
      return false;
    }
    return isEditableElement(document.activeElement);
  });
  const [isScrolling, setIsScrolling] = useState(false);

  useEffect(() => {
    if (!enabled || typeof document === "undefined") {
      setIsEditing(false);
      return;
    }

    setIsEditing(isEditableElement(document.activeElement));

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : document.activeElement;
      setIsEditing(isEditableElement(target));
    };

    const handleFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Element) {
        setIsEditing(isEditableElement(event.relatedTarget));
        return;
      }
      const active = document.activeElement;
      if (active && active !== event.target) {
        setIsEditing(isEditableElement(active));
        return;
      }
      setIsEditing(false);
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);

    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !isDenseDataRoute(pathname) || typeof window === "undefined") {
      setIsScrolling(false);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleScroll = () => {
      setIsScrolling(true);
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        setIsScrolling(false);
      }, SCROLL_UNTUCK_DELAY_MS);
    };

    const mainContent =
      typeof document !== "undefined" ? document.getElementById("main-content") : null;

    window.addEventListener("scroll", handleScroll, { passive: true });
    mainContent?.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      mainContent?.removeEventListener("scroll", handleScroll);
      if (timer !== null) {
        clearTimeout(timer);
      }
    };
  }, [enabled, pathname]);

  return enabled && !hovered && !open && !dragging && (isEditing || isScrolling);
}

/**
 * Invokes a celebration callback whenever a new dataset is added to the data store
 * after the initial mount snapshot.
 */
export function useDatasetImportCelebration(onNewDataset: (datasetName: string) => void): void {
  const { datasets } = useMascotHost().useDatasets();
  const knownIdsRef = useRef<Set<string> | null>(null);
  const onNewDatasetRef = useRef(onNewDataset);

  useEffect(() => {
    onNewDatasetRef.current = onNewDataset;
  }, [onNewDataset]);

  useEffect(() => {
    if (knownIdsRef.current === null) {
      knownIdsRef.current = new Set(datasets.map((d) => d.id));
      return;
    }

    for (const dataset of datasets) {
      if (!knownIdsRef.current.has(dataset.id)) {
        knownIdsRef.current.add(dataset.id);
        onNewDatasetRef.current(dataset.name);
      }
    }
  }, [datasets]);
}
