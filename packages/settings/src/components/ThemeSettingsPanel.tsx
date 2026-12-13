"use client";

import { Button, cn } from "@dn/ui";
import * as React from "react";

export interface ThemeSettings {
  theme: "system" | "light" | "dark";
  fontSize: number;
  reduceMotion: boolean;
}

export interface ThemeSettingsPanelProps {
  settings: ThemeSettings;
  onChange: (updated: Partial<ThemeSettings>) => void;
  className?: string;
}

export function ThemeSettingsPanel({ settings, onChange, className }: ThemeSettingsPanelProps) {
  return (
    <div data-testid="theme-settings-panel" className={cn("space-y-6 max-w-xl", className)}>
      <div>
        <label className="text-sm font-medium">Appearance Theme</label>
        <p className="text-xs text-muted-foreground mb-3">
          Select how Data Navigator looks across windows and dialogs.
        </p>
        <div className="flex gap-2">
          {(["system", "light", "dark"] as const).map((mode) => (
            <Button
              key={mode}
              type="button"
              variant={settings.theme === mode ? "default" : "outline"}
              onClick={() => onChange({ theme: mode })}
              data-testid={`theme-option-${mode}`}
              className="capitalize"
            >
              {mode}
            </Button>
          ))}
        </div>
      </div>

      <div>
        <label className="text-sm font-medium">Font Scale</label>
        <p className="text-xs text-muted-foreground mb-2">
          Base typography sizing ({settings.fontSize}px).
        </p>
        <input
          type="range"
          min="12"
          max="20"
          step="1"
          value={settings.fontSize}
          onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
          data-testid="font-size-slider"
          className="w-full cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <div>
          <label className="text-sm font-medium">Reduce Motion</label>
          <p className="text-xs text-muted-foreground">
            Minimize animations during window operations and transitions.
          </p>
        </div>
        <input
          type="checkbox"
          checked={settings.reduceMotion}
          onChange={(e) => onChange({ reduceMotion: e.target.checked })}
          data-testid="reduce-motion-toggle"
          className="rounded border-border w-4 h-4"
        />
      </div>
    </div>
  );
}
