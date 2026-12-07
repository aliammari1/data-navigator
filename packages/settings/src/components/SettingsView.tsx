"use client";

import { cn } from "@dn/ui";
import * as React from "react";

export interface SettingsTab {
  id: string;
  label: string;
  description?: string;
}

export interface SettingsViewProps {
  tabs: SettingsTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: React.ReactNode;
  className?: string;
}

export function SettingsView({
  tabs,
  activeTab,
  onTabChange,
  children,
  className,
}: SettingsViewProps) {
  return (
    <div
      data-testid="settings-view"
      className={cn("flex h-full min-h-[400px] bg-background text-foreground", className)}
    >
      <div className="w-48 border-r border-border p-3 space-y-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1 mb-2">
          Settings
        </h2>
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`settings-tab-${tab.id}`}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "w-full text-left px-3 py-2 rounded text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "hover:bg-muted/50 text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 p-6 overflow-auto" data-testid="settings-content">
        {children}
      </div>
    </div>
  );
}
