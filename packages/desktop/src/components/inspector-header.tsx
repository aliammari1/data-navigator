"use client";

import { ArrowLeftRight, Maximize2, Minimize2, X } from "lucide-react";

export interface InspectorHeaderProps {
  isLeft: boolean;
  isWide: boolean;
  onToggleDockSide: () => void;
  onToggleWide: () => void;
  onClose: () => void;
}

export function InspectorHeader({
  isLeft,
  isWide,
  onToggleDockSide,
  onToggleWide,
  onClose,
}: InspectorHeaderProps) {
  return (
    <header
      className="flex shrink-0 items-center justify-between border-b px-3.5 py-2.5"
      style={{ borderColor: "var(--glass-hairline)" }}
    >
      <div className="flex items-center gap-2">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
          <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
        </span>
        <span
          className="text-[13px] font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-nerd)" }}
        >
          Inspecteur Moudir
        </span>
        <span
          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
          style={{
            background: "rgba(255, 255, 255, 0.08)",
            color: "var(--glass-text-dim)",
          }}
        >
          {isLeft ? "Gauche" : "Droite"}
        </span>
      </div>

      <div className="flex items-center gap-1">
        {/* Toggle Dock Side */}
        <button
          type="button"
          onClick={onToggleDockSide}
          title={isLeft ? "Ancrer l'inspecteur à droite" : "Ancrer l'inspecteur à gauche"}
          aria-label={isLeft ? "Ancrer à droite" : "Ancrer à gauche"}
          className="grid size-7 place-items-center rounded-lg transition-colors hover:bg-foreground/10"
          style={{ color: "var(--glass-text-dim)" }}
        >
          <ArrowLeftRight className="size-3.5" />
        </button>

        {/* Toggle Wide Mode */}
        <button
          type="button"
          onClick={onToggleWide}
          title={isWide ? "Réduire la largeur" : "Agrandir pour aperçu des tables"}
          aria-label={isWide ? "Réduire" : "Agrandir"}
          className="grid size-7 place-items-center rounded-lg transition-colors hover:bg-foreground/10"
          style={{ color: "var(--glass-text-dim)" }}
        >
          {isWide ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
        </button>

        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'inspecteur"
          className="grid size-7 place-items-center rounded-lg transition-colors hover:bg-foreground/10"
          style={{ color: "var(--glass-text-dim)" }}
        >
          <X className="size-4" />
        </button>
      </div>
    </header>
  );
}
