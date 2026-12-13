"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Section } from "../../components/SettingsControls.js";
import { type SettingsRuntimeMode, useSettingsHost } from "../../host.js";

export function ConnectionPanel() {
  const { runtime } = useSettingsHost();
  const mode = runtime.useMode();
  const [busy, setBusy] = useState(false);

  const changeMode = async (next: SettingsRuntimeMode) => {
    if (next === mode || busy) return;
    setBusy(true);
    try {
      const selected = await runtime.setMode(next);
      toast.success(
        selected === "offline"
          ? "Mode seul : aucun partage réseau"
          : "Mode invités : vous pouvez ouvrir une session LAN",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de changer le mode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Connexion" icon={Wifi}>
      <p className="mb-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Par défaut, Data Navigator fonctionne seul sur cet ordinateur (recommandé). Activez le mode
        invités uniquement lorsque des collègues doivent rejoindre via leur navigateur sur le même
        réseau.
      </p>
      <div role="group" aria-label="Mode de connexion" className="grid gap-3 sm:grid-cols-2">
        {[
          {
            id: "offline" as const,
            icon: WifiOff,
            title: "Seul (défaut)",
            description: "Travail local. Aucune barre Invités LAN ni session partagée.",
          },
          {
            id: "online" as const,
            icon: Wifi,
            title: "Invités sur le LAN",
            description: "Autorise une session hébergée ici et les liens d’invitation navigateur.",
          },
        ].map((option) => {
          const Icon = option.icon;
          const selected = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              disabled={busy}
              onClick={() => void changeMode(option.id)}
              className={`min-h-32 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-accent"}`}
            >
              <Icon
                className={`mb-3 size-5 ${selected ? "text-primary" : "text-muted-foreground"}`}
              />
              <span className="block text-sm font-semibold text-foreground">{option.title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
      {mode === "online" && (
        <p className="mt-4 text-xs text-muted-foreground">
          Démarrez la session via Invités LAN (en bas à droite), puis partagez le lien depuis
          Collaboration → Inviter. Les invités n’ont pas besoin d’installer l’application.
        </p>
      )}
    </Section>
  );
}
