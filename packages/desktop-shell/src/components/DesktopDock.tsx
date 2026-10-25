"use client";

import React from "react";
import type { DockItem } from "../contracts/index.js";

export interface DesktopDockProps {
  items: DockItem[];
  className?: string;
}

export function DesktopDock({ items, className = "" }: DesktopDockProps) {
  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl border border-white/20 bg-background/80 p-2 shadow-2xl backdrop-blur-xl z-50 ${className}`}
      data-testid="desktop-dock"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          title={item.title}
          className={`group relative flex h-10 w-10 flex-col items-center justify-center rounded-xl transition-all duration-200 hover:-translate-y-1 hover:scale-105 active:scale-95 ${
            item.isActive
              ? "bg-primary text-primary-foreground shadow-md"
              : "bg-muted/70 text-foreground hover:bg-muted"
          }`}
          data-testid={`dock-item-${item.id}`}
        >
          <span className="text-xs font-semibold">{item.title[0]}</span>

          {/* Running / open indicator dot */}
          {item.isOpen && (
            <span
              className={`absolute -bottom-1 h-1 w-1 rounded-full ${
                item.isActive ? "bg-primary-foreground" : "bg-primary"
              }`}
            />
          )}
        </button>
      ))}
    </div>
  );
}
