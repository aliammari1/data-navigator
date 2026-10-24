"use client";

import { Check, Eye, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useShallow } from "zustand/shallow";
import type { AccentColor, DensityMode } from "@/core/stores/settings-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { cn } from "@/shared/utils";
import { Section, SettingRow, SettingSelect, Toggle } from "../controls";

const ACCENTS: { value: AccentColor; label: string; bg: string }[] = [
  { value: "blue", label: "Blue", bg: "bg-blue-600" },
  { value: "indigo", label: "Indigo", bg: "bg-indigo-500" },
  { value: "violet", label: "Violet", bg: "bg-violet-500" },
  { value: "cyan", label: "Cyan", bg: "bg-cyan-500" },
  { value: "emerald", label: "Emerald", bg: "bg-emerald-500" },
  { value: "amber", label: "Amber", bg: "bg-amber-500" },
  { value: "rose", label: "Rose", bg: "bg-rose-500" },
];

export function AppearancePanel() {
  const {
    theme,
    accentColor,
    density,
    animationsEnabled,
    showBreadcrumbs,
    sidebarPinned,
    compactNumbers,
  } = useSettingsStore(
    useShallow((s) => ({
      theme: s.theme,
      accentColor: s.accentColor,
      density: s.density,
      animationsEnabled: s.animationsEnabled,
      showBreadcrumbs: s.showBreadcrumbs,
      sidebarPinned: s.sidebarPinned,
      compactNumbers: s.compactNumbers,
    })),
  );

  // Setters are stable references — pull them individually (no re-render churn).
  const setTheme = useSettingsStore((s) => s.setTheme);
  const setAccentColor = useSettingsStore((s) => s.setAccentColor);
  const setDensity = useSettingsStore((s) => s.setDensity);
  const setAnimationsEnabled = useSettingsStore((s) => s.setAnimationsEnabled);
  const setShowBreadcrumbs = useSettingsStore((s) => s.setShowBreadcrumbs);
  const setSidebarPinned = useSettingsStore((s) => s.setSidebarPinned);
  const setCompactNumbers = useSettingsStore((s) => s.setCompactNumbers);

  return (
    <>
      <Section title="Thème" icon={Moon}>
        <SettingRow
          label="Mode d'affichage"
          description="Suit les préférences de votre système d'exploitation"
        >
          <div className="flex gap-1.5" role="radiogroup" aria-label="Mode d'affichage">
            {(["dark", "light", "system"] as const).map((t) => {
              const Icon = t === "dark" ? Moon : t === "light" ? Sun : Monitor;
              const active = theme === t;
              const label = t === "dark" ? "Sombre" : t === "light" ? "Clair" : "Système";
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(t)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors border",
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-muted text-muted-foreground border-border hover:text-foreground",
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </SettingRow>
      </Section>

      <Section title="Couleur d'accentuation" icon={Palette}>
        <div
          className="flex flex-wrap gap-x-4 gap-y-3 py-1"
          role="radiogroup"
          aria-label="Couleur d'accentuation"
        >
          {ACCENTS.map((a) => {
            const active = accentColor === a.value;
            return (
              <button
                key={a.value}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={a.label}
                onClick={() => setAccentColor(a.value)}
                className="group flex min-w-12 flex-col items-center gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <div
                  className={cn(
                    "w-9 h-9 rounded-xl transition-all border-2 flex items-center justify-center",
                    a.bg,
                    active
                      ? "border-foreground scale-110"
                      : "border-transparent group-hover:scale-105",
                  )}
                >
                  {active && <Check className="w-5 h-5 text-white" />}
                </div>
                <span className="text-[10px] text-muted-foreground">{a.label}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Mise en page & Affichage" icon={Eye}>
        <SettingRow
          label="Densité"
          description="Ajuste les espacements et marges dans toute l'application"
        >
          <SettingSelect<DensityMode>
            value={density}
            onChange={setDensity}
            ariaLabel="Densité"
            options={[
              { value: "compact", label: "Compact" },
              { value: "comfortable", label: "Confortable" },
              { value: "spacious", label: "Spacieux" },
            ]}
          />
        </SettingRow>
        <Toggle
          checked={animationsEnabled}
          onChange={setAnimationsEnabled}
          label="Activer les animations"
          description="Transitions fluides dans toute l'application"
        />
        <Toggle
          checked={showBreadcrumbs}
          onChange={setShowBreadcrumbs}
          label="Afficher le fil d'Ariane"
          description="Navigation hiérarchique dans la barre supérieure"
        />
        <Toggle
          checked={sidebarPinned}
          onChange={setSidebarPinned}
          label="Épingler la barre latérale"
          description="Garder la barre latérale toujours déployée"
        />
        <Toggle
          checked={compactNumbers}
          onChange={setCompactNumbers}
          label="Nombres abrégés"
          description="Afficher 1,2 M au lieu de 1 200 000"
        />
      </Section>
    </>
  );
}
