import type { ColType } from "./types.js";

export function inferType(dbType: string): ColType {
  const t = dbType.toUpperCase();
  if (/INT|BIGINT|FLOAT|DOUBLE|DECIMAL|NUMERIC|REAL/.test(t)) return "number";
  if (/DATE|TIME|TIMESTAMP/.test(t)) return "date";
  if (/BOOL/.test(t)) return "boolean";
  return "string";
}

export function genId(): string {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 12);
  if (c?.getRandomValues) {
    const buf = new Uint8Array(8);
    c.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function fmtVal(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? "");
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return Number.isInteger(n) ? n.toLocaleString() : n.toFixed(2);
}

export interface QueryPreset {
  id: string;
  label: string;
  prompt: string;
  category?: string;
}

/**
 * A human-readable dataset label for non-technical surfaces. Telecom extracts
 * carry long generated file names, so they read as their business meaning.
 */
export function friendlyDatasetName(dataset: {
  name: string;
  columns?: Array<{ name: string }>;
}): string {
  if (isTelecomDataset(dataset)) {
    return "Transactions télécom";
  }
  const base = dataset.name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : dataset.name;
}

export function isTelecomDataset(
  dataset: { name?: string; columns?: Array<{ name: string }> } | null | undefined,
): boolean {
  if (!dataset) return false;
  const name = (dataset.name || "").toLowerCase();
  const cols = (dataset.columns || []).map((c) => c.name.toLowerCase());
  return (
    name.includes("telecom") ||
    name.includes("dailytransaction") ||
    name.includes("transaction") ||
    cols.some(
      (c) =>
        c.includes("transaction") ||
        c.includes("canal") ||
        c.includes("operator") ||
        c.includes("amount") ||
        c.includes("statut") ||
        c.includes("status") ||
        c.includes("source_system"),
    )
  );
}

export const TELECOM_QUERY_PRESETS: QueryPreset[] = [
  {
    id: "telecom-top-channels",
    label: "Top 5 canaux par revenu",
    prompt: "Quels sont les 5 principaux canaux en termes de volume et chiffre d'affaires ?",
    category: "Performance",
  },
  {
    id: "telecom-hourly-peaks",
    label: "Heures de pointe d'échecs",
    prompt:
      "Identifie les heures de pointe et analyse la répartition des échecs par tranche horaire.",
    category: "Horaires",
  },
  {
    id: "telecom-success-rate",
    label: "Taux de succès & statuts",
    prompt:
      "Analyse la distribution des statuts de transaction et calcule le taux de succès global.",
    category: "Statuts",
  },
  {
    id: "telecom-ussd-vs-web",
    label: "Conversion USSD vs Web",
    prompt: "Compare les volumes, taux de succès et montants moyens entre les canaux USSD et Web.",
    category: "Canaux",
  },
  {
    id: "telecom-top-errors",
    label: "Top erreurs & anomalies",
    prompt:
      "Quels sont les codes d'erreur les plus fréquents et quelles sont les anomalies détectées ?",
    category: "Qualité",
  },
];

export const GENERAL_QUERY_PRESETS: QueryPreset[] = [
  {
    id: "general-summary",
    label: "Résumé des colonnes & types",
    prompt: "Résume les colonnes et types de ce jeu de données.",
    category: "Général",
  },
  {
    id: "general-anomalies",
    label: "Valeurs manquantes & anomalies",
    prompt: "Quelles colonnes ont des valeurs nulles ou des valeurs aberrantes ?",
    category: "Qualité",
  },
  {
    id: "general-stats",
    label: "Statistiques descriptives",
    prompt: "Donne les statistiques descriptives principales des colonnes numériques.",
    category: "Statistiques",
  },
  {
    id: "general-distribution",
    label: "Répartition des valeurs clés",
    prompt: "Génère une analyse de répartition sur les principales colonnes catégorielles.",
    category: "Analyse",
  },
];
