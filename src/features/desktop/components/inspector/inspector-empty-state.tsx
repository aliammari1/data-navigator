"use client";

import { Box } from "lucide-react";

export function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <span
        className="grid size-12 place-items-center rounded-2xl border"
        style={{
          background: "var(--glass-bg)",
          borderColor: "var(--glass-hairline)",
        }}
      >
        <Box className="size-5" style={{ color: "var(--glass-text-dim)" }} />
      </span>
      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] font-semibold text-foreground">Aucune sélection active</p>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Cliquez sur un jeu de données, un document PDF, un dossier ou un graphique pour faire
          apparaître son profil, prévisualiser les lignes DuckDB et lancer les actions IA.
        </p>
      </div>
    </div>
  );
}
