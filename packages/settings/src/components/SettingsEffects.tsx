"use client";

/**
 * Portable settings effects applier.
 *
 * Applies persisted appearance preferences (`theme`, `accentColor`, `density`)
 * to `:root` CSS custom properties and data attributes, reconciles bidirectional
 * theme storage sync on initial mount, and invokes the host's `onApplySettings`
 * callback so performance and appearance tokens stay in sync.
 */

import { useEffect, useRef } from "react";
import type { AccentColorValue, DensityModeValue, ThemeValue } from "../schema.js";

export const ACCENT_OKLCH: Record<
  AccentColorValue,
  { primary: { light: string; dark: string }; ring: { light: string; dark: string } }
> = {
  blue: {
    primary: { light: "oklch(0.575 0.214 266)", dark: "oklch(0.675 0.16 266)" },
    ring: { light: "oklch(0.6 0.2 266)", dark: "oklch(0.7 0.15 266)" },
  },
  indigo: {
    primary: { light: "oklch(0.52 0.18 277)", dark: "oklch(0.7 0.16 277)" },
    ring: { light: "oklch(0.6 0.17 277)", dark: "oklch(0.72 0.15 277)" },
  },
  violet: {
    primary: { light: "oklch(0.52 0.2 300)", dark: "oklch(0.71 0.17 300)" },
    ring: { light: "oklch(0.6 0.19 300)", dark: "oklch(0.73 0.16 300)" },
  },
  cyan: {
    primary: { light: "oklch(0.52 0.105 223)", dark: "oklch(0.8 0.14 205)" },
    ring: { light: "oklch(0.609 0.126 222)", dark: "oklch(0.75 0.13 206)" },
  },
  emerald: {
    primary: { light: "oklch(0.55 0.13 163)", dark: "oklch(0.76 0.16 163)" },
    ring: { light: "oklch(0.6 0.14 163)", dark: "oklch(0.74 0.15 163)" },
  },
  amber: {
    primary: { light: "oklch(0.66 0.16 66)", dark: "oklch(0.83 0.13 66)" },
    ring: { light: "oklch(0.7 0.16 66)", dark: "oklch(0.8 0.14 66)" },
  },
  rose: {
    primary: { light: "oklch(0.58 0.21 16)", dark: "oklch(0.72 0.19 16)" },
    ring: { light: "oklch(0.63 0.2 16)", dark: "oklch(0.74 0.18 16)" },
  },
};

export const DENSITY_TOKENS: Record<DensityModeValue, { radius: string; space: string }> = {
  compact: { radius: "0.5rem", space: "0.5rem" },
  comfortable: { radius: "0.75rem", space: "0.875rem" },
  spacious: { radius: "1rem", space: "1.25rem" },
};

export interface SettingsEffectsAppearance {
  theme: ThemeValue;
  accentColor: AccentColorValue;
  density: DensityModeValue;
  animationsEnabled: boolean;
  compactNumbers: boolean;
}

export interface SettingsEffectsPerformance {
  duckdbWorkers: number;
  maxMemoryMB: number;
  virtualizeThreshold: number;
  cacheQueries: boolean;
  enableWASMStreaming: boolean;
}

export interface SettingsEffectsProps {
  appearance: SettingsEffectsAppearance;
  performance: SettingsEffectsPerformance;
  resolvedTheme: "light" | "dark" | string | undefined;
  onApplyTheme: (theme: ThemeValue) => void;
  onSyncStoreTheme: (theme: ThemeValue) => void;
  onApplySettings?: (input: {
    appearance: SettingsEffectsAppearance;
    performance: SettingsEffectsPerformance;
  }) => void;
  themeStorageKey?: string;
}

export function SettingsEffects({
  appearance,
  performance,
  resolvedTheme,
  onApplyTheme,
  onSyncStoreTheme,
  onApplySettings,
  themeStorageKey = "theme",
}: SettingsEffectsProps) {
  const { theme, accentColor, density, animationsEnabled, compactNumbers } = appearance;
  const themeInitDone = useRef(false);

  useEffect(() => {
    if (!themeInitDone.current) {
      themeInitDone.current = true;
      const providerStored =
        typeof localStorage !== "undefined" ? localStorage.getItem(themeStorageKey) : null;
      if (
        (providerStored === "light" || providerStored === "dark" || providerStored === "system") &&
        providerStored !== theme
      ) {
        onSyncStoreTheme(providerStored);
        return;
      }
    }
    onApplyTheme(theme);
  }, [theme, onApplyTheme, onSyncStoreTheme, themeStorageKey]);

  useEffect(() => {
    onApplySettings?.({
      appearance: { theme, accentColor, density, animationsEnabled, compactNumbers },
      performance: {
        duckdbWorkers: performance.duckdbWorkers,
        maxMemoryMB: performance.maxMemoryMB,
        virtualizeThreshold: performance.virtualizeThreshold,
        cacheQueries: performance.cacheQueries,
        enableWASMStreaming: performance.enableWASMStreaming,
      },
    });
  }, [
    onApplySettings,
    theme,
    accentColor,
    density,
    animationsEnabled,
    compactNumbers,
    performance.duckdbWorkers,
    performance.maxMemoryMB,
    performance.virtualizeThreshold,
    performance.cacheQueries,
    performance.enableWASMStreaming,
  ]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const variant = resolvedTheme === "light" ? "light" : "dark";
    const accent = ACCENT_OKLCH[accentColor] ?? ACCENT_OKLCH.blue;
    root.style.setProperty("--primary", accent.primary[variant]);
    root.style.setProperty("--ring", accent.ring[variant]);
    root.style.setProperty("--sidebar-primary", accent.primary[variant]);
    root.style.setProperty("--sidebar-ring", accent.ring[variant]);
    root.dataset.accent = accentColor;
  }, [accentColor, resolvedTheme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const tokens = DENSITY_TOKENS[density] ?? DENSITY_TOKENS.comfortable;
    root.style.setProperty("--radius", tokens.radius);
    root.style.setProperty("--dn-space", tokens.space);
    root.dataset.density = density;
  }, [density]);

  return null;
}
