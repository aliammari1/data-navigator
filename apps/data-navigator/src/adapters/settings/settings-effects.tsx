/**
 * Host wrapper for `@dn/settings/ui`'s `SettingsEffects`.
 *
 * Binds `useSettingsStore`, `useTheme`, `applySettings`, and `STORAGE_KEYS.theme`
 * so the portable effects applier owns DOM token updates and bidirectional theme
 * reconciliation without importing host modules.
 */

import { SettingsEffects as PortableSettingsEffects } from "@dn/settings/ui";
import { STORAGE_KEYS } from "@dn/storage";
import { useShallow } from "zustand/shallow";
import { applySettings } from "@/adapters/storage";
import { useTheme } from "@/components/theme-provider";
import { useSettingsStore } from "@/core/stores/settings-store";

export function SettingsEffects() {
  const { theme, accentColor, density, animationsEnabled, compactNumbers, performance } =
    useSettingsStore(
      useShallow((s) => ({
        theme: s.theme,
        accentColor: s.accentColor,
        density: s.density,
        animationsEnabled: s.animationsEnabled,
        compactNumbers: s.compactNumbers,
        performance: s.performance,
      })),
    );
  const storeSetTheme = useSettingsStore((s) => s.setTheme);
  const { setTheme, resolvedTheme } = useTheme();

  return (
    <PortableSettingsEffects
      appearance={{ theme, accentColor, density, animationsEnabled, compactNumbers }}
      performance={performance}
      resolvedTheme={resolvedTheme}
      onApplyTheme={setTheme}
      onSyncStoreTheme={storeSetTheme}
      onApplySettings={applySettings}
      themeStorageKey={STORAGE_KEYS.theme}
    />
  );
}
