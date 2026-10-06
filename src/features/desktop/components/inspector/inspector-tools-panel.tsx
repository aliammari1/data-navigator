"use client";

import {
  AlertCircle,
  BarChart3,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Lightbulb,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { PromptPill } from "./inspector-prompt-pill";

export interface InspectorToolsPanelProps {
  title: string;
  onExportCsv: () => void;
  onExportJson: () => void;
  onCopySql: () => void;
  onOpenSqlRunner: () => void;
  onAskMoudir: (customPrompt?: string) => void;
}

export function InspectorToolsPanel({
  title,
  onExportCsv,
  onExportJson,
  onCopySql,
  onOpenSqlRunner,
  onAskMoudir,
}: InspectorToolsPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      {/* Export & SQL Toolbar */}
      <div className="flex flex-col gap-2">
        <h3
          className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          style={{ color: "var(--glass-text-dim)" }}
        >
          Exports & Requêtes DuckDB
        </h3>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition hover:bg-foreground/10"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <Download className="size-3.5 text-emerald-500" />
            <span>Exporter CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition hover:bg-foreground/10"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <FileSpreadsheet className="size-3.5 text-sky-500" />
            <span>Exporter JSON</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCopySql}
            className="flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition hover:bg-foreground/10"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <Copy className="size-3.5 text-amber-500" />
            <span>Copier SQL</span>
          </button>
          <button
            type="button"
            onClick={onOpenSqlRunner}
            className="flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-medium transition hover:bg-foreground/10"
            style={{
              background: "var(--glass-bg)",
              borderColor: "var(--glass-hairline)",
            }}
          >
            <Terminal className="size-3.5 text-purple-500" />
            <span>Terminal SQL</span>
          </button>
        </div>
      </div>

      {/* Moudir AI Intelligence Suite */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-primary" />
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
              Actions Moudir IA
            </h3>
          </div>
          <span className="text-[10px] text-muted-foreground">1-clic direct</span>
        </div>

        {/* Hero Action Button */}
        <button
          type="button"
          onClick={() => onAskMoudir()}
          className="group flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-primary to-primary/80 px-3.5 py-2.5 text-xs font-semibold text-primary-foreground shadow-md transition-all hover:opacity-95 active:scale-[0.98]"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="size-4" />
            <span>Analyser avec Moudir IA</span>
          </div>
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </button>

        {/* Prompt Pills */}
        <div className="grid grid-cols-1 gap-1.5">
          <PromptPill
            icon={<Lightbulb className="size-3.5 text-amber-500" />}
            label="Résumer les points clés"
            onClick={() =>
              onAskMoudir(`Fais une synthèse claire et exécutive du jeu de données « ${title} ».`)
            }
          />
          <PromptPill
            icon={<AlertCircle className="size-3.5 text-rose-500" />}
            label="Détecter les anomalies"
            onClick={() =>
              onAskMoudir(
                `Quelles sont les anomalies, valeurs manquantes ou valeurs atypiques dans « ${title} » ?`,
              )
            }
          />
          <PromptPill
            icon={<TrendingUp className="size-3.5 text-emerald-500" />}
            label="Tendances & corrélations"
            onClick={() =>
              onAskMoudir(
                `Identifie les corrélations et tendances majeures dans les données de « ${title} ».`,
              )
            }
          />
          <PromptPill
            icon={<BarChart3 className="size-3.5 text-sky-500" />}
            label="Proposer des visualisations"
            onClick={() =>
              onAskMoudir(
                `Quels graphiques pertinents recommandes-tu de construire à partir de « ${title} » ?`,
              )
            }
          />
        </div>
      </div>
    </div>
  );
}
