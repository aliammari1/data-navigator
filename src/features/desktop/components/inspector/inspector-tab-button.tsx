"use client";

import type { ReactNode } from "react";

export interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: ReactNode;
}

export function TabButton({ active, onClick, label, icon }: TabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "bg-primary/15 text-primary"
          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
      }`}
    >
      <span>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
