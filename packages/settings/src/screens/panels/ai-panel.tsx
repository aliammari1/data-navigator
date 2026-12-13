"use client";

import { cn } from "@dn/ui";
import { Brain, Check, Cpu, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Toggle } from "../../components/ExtraSettingsControls.js";
import { Section } from "../../components/SettingsControls.js";
import { type SettingsModelOption, useSettingsHost } from "../../host.js";
import { HardwareModelFitCard } from "./hardware-model-fit-card";

/**
 * Active AI model + downloads. Centralizes the model picker that used to only
 * appear once, during Agent Canvas's first-run onboarding wizard — there was
 * no way to change it afterward from any screen. Writes the same
 * `useAIRuntimeStore` every AI-dependent feature reads.
 */
export function AiPanel() {
  const { useSettings, ai } = useSettingsHost();
  const [models, setModels] = useState<SettingsModelOption[] | null>(null);
  const [providerLabel, setProviderLabel] = useState("");
  const { modelId: selected, setModelId: setModel } = ai.useSelectedModel();
  const enableAiCritic = useSettings((s) => s.enableAiCritic);
  const setEnableAiCritic = useSettings((s) => s.setEnableAiCritic);

  // biome-ignore lint/correctness/useExhaustiveDependencies: run once on mount — `selected`/`setModel` seed the initial choice; including them would refetch providers/models on every model change.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { providerLabel: label, models: list } = await ai.loadModels();
      if (!alive) return;
      setProviderLabel(label);
      setModels(list);
      if (list.length > 0 && !list.some((m) => m.id === selected)) {
        setModel(list[0].id);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <Section title="Modèle actif" icon={Brain}>
        {providerLabel && (
          <p className="text-xs text-muted-foreground">
            Moteur : <span className="text-foreground">{providerLabel}</span> — exécution locale,
            aucune connexion requise pour l'inférence.
          </p>
        )}
        {models === null ? (
          <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Vérification des modèles disponibles…
          </div>
        ) : models.length === 0 ? (
          <p className="py-2 text-sm leading-relaxed text-muted-foreground">
            Aucun modèle IA disponible pour le moment. Téléchargez un modèle ci-dessous puis
            sélectionnez-le ici.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modèle IA actif">
            {models.map((item) => {
              const active = selected === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setModel(item.id)}
                  className={cn(
                    "min-h-18 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active
                      ? "border-primary bg-primary/10 shadow-[0_0_0_1px_var(--primary)]"
                      : "border-border bg-muted/40 hover:border-foreground/30",
                  )}
                >
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Cpu className="h-3 w-3 text-muted-foreground" />
                      {item.label}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 flex-none text-primary" />}
                  </div>
                  {item.family && (
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      {item.family}
                      {item.sizeLabel ? ` · ${item.sizeLabel}` : ""}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Qualité & Précision" icon={Brain}>
        <Toggle
          checked={enableAiCritic}
          onChange={setEnableAiCritic}
          label="Passe de révision supplémentaire"
          description="Exécute une seconde passe plus rigoureuse sur les analyses IA générées (plus lent)"
        />
      </Section>

      <Section title="Compatibilité matérielle" icon={Cpu}>
        <HardwareModelFitCard />
      </Section>

      <Section title="Modèles hors ligne" icon={Cpu}>
        <ai.ModelDownloadPanel />
      </Section>
    </>
  );
}
