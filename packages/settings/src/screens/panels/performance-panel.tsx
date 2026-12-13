"use client";

import { Info, Sliders, Zap } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { SettingSelect, SliderSetting, Toggle } from "../../components/ExtraSettingsControls.js";
import { NumberSetting, Section, SettingRow } from "../../components/SettingsControls.js";
import { useSettingsHost } from "../../host.js";

export function PerformancePanel() {
  const { useSettings } = useSettingsHost();
  const {
    duckdbWorkers,
    maxMemoryMB,
    enableWASMStreaming,
    cacheQueries,
    virtualizeThreshold,
    cacheMode,
  } = useSettings(
    useShallow((s) => ({
      duckdbWorkers: s.performance.duckdbWorkers,
      maxMemoryMB: s.performance.maxMemoryMB,
      enableWASMStreaming: s.performance.enableWASMStreaming,
      cacheQueries: s.performance.cacheQueries,
      virtualizeThreshold: s.performance.virtualizeThreshold,
      cacheMode: s.performance.cacheMode,
    })),
  );
  const setPerformance = useSettings((s) => s.setPerformance);

  return (
    <>
      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
        <Info className="mt-0.5 size-4 flex-none text-amber-700 dark:text-amber-400" />
        <span>
          Les modifications des threads et de la limite de mémoire prennent effet au redémarrage de
          l'application.
        </span>
      </div>

      <Section title="Moteur DuckDB" icon={Zap}>
        <SettingRow
          label="Threads d'exécution"
          description="Davantage de threads accélèrent les requêtes volumineuses. Effectif après redémarrage."
        >
          <SliderSetting
            field="duckdbWorkers"
            value={duckdbWorkers}
            onCommit={(v) => setPerformance({ duckdbWorkers: v })}
            min={1}
            max={8}
            step={1}
            ariaLabel="Threads d'exécution DuckDB"
          />
        </SettingRow>
        <SettingRow label="Limite de mémoire">
          <SettingSelect<string>
            value={String(maxMemoryMB)}
            onChange={(v) => setPerformance({ maxMemoryMB: Number(v) })}
            ariaLabel="Limite de mémoire"
            options={[
              { value: "256", label: "256 Mo" },
              { value: "512", label: "512 Mo" },
              { value: "1024", label: "1 Go" },
              { value: "2048", label: "2 Go" },
              { value: "4096", label: "4 Go" },
            ]}
          />
        </SettingRow>
        <Toggle
          checked={enableWASMStreaming}
          onChange={(v) => setPerformance({ enableWASMStreaming: v })}
          label="Démarrage rapide dans le navigateur"
          description="Charge le moteur analytique pendant le téléchargement des fichiers. Concerne la version web."
        />
        <Toggle
          checked={cacheQueries}
          onChange={(v) => setPerformance({ cacheQueries: v })}
          label="Mise en cache des requêtes"
          description="Réutilise les résultats immédiats lors de l'exécution d'une même requête."
        />
      </Section>

      <Section title="Rendu & Virtualisation" icon={Sliders}>
        <SettingRow
          label="Virtualisation des grandes tables"
          description="Active le défilement virtuel lorsque le nombre de lignes dépasse ce seuil."
        >
          <NumberSetting
            field="virtualizeThreshold"
            ariaLabel="Seuil de lignes pour virtualisation"
            value={virtualizeThreshold}
            onCommit={(v) => setPerformance({ virtualizeThreshold: v })}
            suffix="lignes"
            className="w-20"
          />
        </SettingRow>
        <SettingRow
          label="Stratégie de cache"
          description="Le profil basse consommation libère la mémoire plus fréquemment pour préserver les ressources."
        >
          <SettingSelect<"balanced" | "low-memory">
            value={cacheMode}
            onChange={(v) => setPerformance({ cacheMode: v })}
            ariaLabel="Stratégie de cache"
            options={[
              { value: "balanced", label: "Équilibré" },
              { value: "low-memory", label: "Économie de mémoire" },
            ]}
          />
        </SettingRow>
      </Section>
    </>
  );
}
