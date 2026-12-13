"use client";

import { Database, Globe } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { SettingSelect, Toggle } from "../../components/ExtraSettingsControls.js";
import {
  NullDisplayField,
  NumberSetting,
  Section,
  SettingRow,
} from "../../components/SettingsControls.js";
import { useSettingsHost } from "../../host.js";

export function DataPanel() {
  const { useSettings } = useSettingsHost();
  const { defaultRowLimit, nullDisplay, numberLocale, defaultDateFormat, enableQueryHistory } =
    useSettings(
      useShallow((s) => ({
        defaultRowLimit: s.data.defaultRowLimit,
        nullDisplay: s.data.nullDisplay,
        numberLocale: s.data.numberLocale,
        defaultDateFormat: s.data.defaultDateFormat,
        enableQueryHistory: s.data.enableQueryHistory,
      })),
    );
  const setData = useSettings((s) => s.setData);

  return (
    <>
      <Section title="Aperçu des données" icon={Database}>
        <SettingRow
          label="Nombre de lignes à afficher"
          description="Nombre maximal de lignes chargées lors de la prévisualisation (100–1 000 000)."
        >
          <NumberSetting
            field="defaultRowLimit"
            value={defaultRowLimit}
            onCommit={(v) => setData({ defaultRowLimit: v })}
            suffix="lignes"
          />
        </SettingRow>
        <SettingRow
          label="Valeurs manquantes"
          description="Texte affiché pour les cellules vides dans les tableaux."
        >
          <NullDisplayField value={nullDisplay} onCommit={(v) => setData({ nullDisplay: v })} />
        </SettingRow>
      </Section>

      <Section title="Formatage" icon={Globe}>
        <SettingRow label="Format régional des nombres">
          <SettingSelect<string>
            value={numberLocale}
            onChange={(v) => setData({ numberLocale: v })}
            ariaLabel="Format régional"
            options={[
              { value: "fr-FR", label: "Français (FR)" },
              { value: "en-US", label: "Anglais (US)" },
              { value: "en-GB", label: "Anglais (UK)" },
              { value: "de-DE", label: "Allemand (DE)" },
              { value: "ar-SA", label: "Arabe (SA)" },
            ]}
          />
        </SettingRow>
        <SettingRow label="Format des dates">
          <SettingSelect<string>
            value={defaultDateFormat}
            onChange={(v) => setData({ defaultDateFormat: v })}
            ariaLabel="Format des dates"
            options={[
              { value: "dd/MM/yyyy", label: "31/12/2025" },
              { value: "yyyy-MM-dd", label: "2025-01-01" },
              { value: "MMM d, yyyy", label: "1 janv. 2025" },
              { value: "MM/dd/yyyy", label: "12/31/2025 (US)" },
            ]}
          />
        </SettingRow>
        <Toggle
          checked={enableQueryHistory}
          onChange={(v) => setData({ enableQueryHistory: v })}
          label="Enregistrer l'historique des requêtes"
          description="Conserve les requêtes SQL et questions en langage naturel pour les réutiliser facilement."
        />
      </Section>
    </>
  );
}
