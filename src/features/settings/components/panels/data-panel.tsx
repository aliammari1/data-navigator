"use client";

import { Database, Globe } from "lucide-react";
import { useShallow } from "zustand/shallow";
import { useSettingsStore } from "@/core/stores/settings-store";
import {
  NullDisplayField,
  NumberSetting,
  Section,
  SettingRow,
  SettingSelect,
  Toggle,
} from "../controls";

export function DataPanel() {
  const { defaultRowLimit, nullDisplay, numberLocale, defaultDateFormat, enableQueryHistory } =
    useSettingsStore(
      useShallow((s) => ({
        defaultRowLimit: s.data.defaultRowLimit,
        nullDisplay: s.data.nullDisplay,
        numberLocale: s.data.numberLocale,
        defaultDateFormat: s.data.defaultDateFormat,
        enableQueryHistory: s.data.enableQueryHistory,
      })),
    );
  const setData = useSettingsStore((s) => s.setData);

  return (
    <>
      <Section title="Data previews" icon={Database}>
        <SettingRow
          label="Rows to show in previews"
          description="Choose how many rows a dataset preview can display (100–1,000,000)."
        >
          <NumberSetting
            field="defaultRowLimit"
            value={defaultRowLimit}
            onCommit={(v) => setData({ defaultRowLimit: v })}
            suffix="rows"
          />
        </SettingRow>
        <SettingRow label="Missing values" description="Text shown for empty values in tables.">
          <NullDisplayField value={nullDisplay} onCommit={(v) => setData({ nullDisplay: v })} />
        </SettingRow>
      </Section>

      <Section title="Formatting" icon={Globe}>
        <SettingRow label="Number format region">
          <SettingSelect<string>
            value={numberLocale}
            onChange={(v) => setData({ numberLocale: v })}
            ariaLabel="Number locale"
            options={[
              { value: "en-US", label: "English (US)" },
              { value: "en-GB", label: "English (UK)" },
              { value: "de-DE", label: "German (DE)" },
              { value: "fr-FR", label: "French (FR)" },
              { value: "ar-SA", label: "Arabic (SA)" },
            ]}
          />
        </SettingRow>
        <SettingRow label="Date format">
          <SettingSelect<string>
            value={defaultDateFormat}
            onChange={(v) => setData({ defaultDateFormat: v })}
            ariaLabel="Date format"
            options={[
              { value: "MMM d, yyyy", label: "Jan 1, 2025" },
              { value: "yyyy-MM-dd", label: "2025-01-01" },
              { value: "dd/MM/yyyy", label: "31/12/2025" },
              { value: "MM/dd/yyyy", label: "12/31/2025 (US)" },
            ]}
          />
        </SettingRow>
        <Toggle
          checked={enableQueryHistory}
          onChange={(v) => setData({ enableQueryHistory: v })}
          label="Save query history"
          description="Keep previous SQL and plain-language queries so you can reuse them."
        />
      </Section>
    </>
  );
}
