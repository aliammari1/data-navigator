"use client";

import { ArrowLeft, ArrowRight, CircleHelp, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export type ReaderPreset = "comfortable" | "compact";

export interface ReaderShortcut {
  keys: string;
  label: string;
}

export function ReaderViewControls({
  canBack,
  canForward,
  onBack,
  onForward,
  focused,
  onFocusChange,
  preset,
  onPresetChange,
  shortcuts,
}: {
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
  preset: ReaderPreset;
  onPresetChange: (preset: ReaderPreset) => void;
  shortcuts: ReaderShortcut[];
}) {
  const [showHelp, setShowHelp] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, [contenteditable='true']")) return;
      const reader = containerRef.current?.closest("[data-office-reader]");
      if (!reader?.contains(target)) return;
      event.preventDefault();
      setShowHelp((open) => !open);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative flex items-center gap-0.5"
      role="toolbar"
      aria-label="Affichage du fichier"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Position précédente"
        disabled={!canBack}
        onClick={onBack}
      >
        <ArrowLeft className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Position suivante"
        disabled={!canForward}
        onClick={onForward}
      >
        <ArrowRight className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={focused ? "Quitter le mode concentration" : "Activer le mode concentration"}
        aria-pressed={focused}
        onClick={() => onFocusChange(!focused)}
      >
        {focused ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
      </Button>
      <select
        aria-label="Densité de l’affichage"
        value={preset}
        onChange={(event) => onPresetChange(event.target.value as ReaderPreset)}
        className="h-8 max-w-28 rounded-md border border-border bg-background px-1.5 text-xs text-foreground"
      >
        <option value="comfortable">Confort</option>
        <option value="compact">Compact</option>
      </select>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Raccourcis clavier"
        aria-expanded={showHelp}
        onClick={() => setShowHelp((open) => !open)}
      >
        <CircleHelp className="size-4" />
      </Button>
      {showHelp && (
        <div className="absolute right-0 top-full z-50 mt-2 min-w-52 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg">
          <div className="mb-2 text-xs font-semibold">Raccourcis clavier</div>
          <dl className="space-y-1.5 text-xs">
            {shortcuts.map(({ keys, label }) => (
              <div key={`${keys}:${label}`} className="flex items-center justify-between gap-4">
                <dt>{label}</dt>
                <dd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono">
                  {keys}
                </dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4">
              <dt>Afficher cette aide</dt>
              <dd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono">?</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
