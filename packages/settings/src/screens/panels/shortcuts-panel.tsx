"use client";

import { Keyboard } from "lucide-react";
import { Section } from "../../components/SettingsControls.js";
import { useSettingsHost } from "../../host.js";

/**
 * Renders the canonical shortcut list from the shared `APP_SHORTCUTS` source of
 * truth — the same list the floating ShortcutsButton shows — so the two never
 * drift (the previous hard-coded list advertised bindings that weren't wired).
 */
export function ShortcutsPanel() {
  const { shortcuts } = useSettingsHost();
  return (
    <Section title="Raccourcis clavier" icon={Keyboard}>
      <p className="text-sm text-muted-foreground">
        Utilisez ces raccourcis clavier pour naviguer et agir plus rapidement dans l'espace de
        travail.
      </p>
      <div className="divide-y divide-border">
        {shortcuts.list.map((shortcut) => (
          <div
            key={shortcut.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
          >
            <span className="text-sm text-foreground">{shortcut.label}</span>
            <div className="flex items-center gap-1">
              {shortcut.combo.map((token, i) => (
                <span key={token} className="flex items-center">
                  {i > 0 && <span className="text-muted-foreground mx-0.5">+</span>}
                  <kbd className="px-2 py-0.5 bg-muted border border-border rounded text-[11px] text-foreground font-mono">
                    {shortcuts.formatKey(token)}
                  </kbd>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
