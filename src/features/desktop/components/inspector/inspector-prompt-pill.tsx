"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface PromptPillProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}

export function PromptPill({ icon, label, onClick }: PromptPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors hover:border-primary/40 hover:bg-primary/5"
      style={{
        borderColor: "var(--glass-hairline)",
        background: "var(--glass-bg)",
      }}
    >
      <div className="flex items-center gap-2">
        <span className="shrink-0">{icon}</span>
        <span className="truncate text-foreground">{label}</span>
      </div>
      <ChevronRight className="size-3 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
