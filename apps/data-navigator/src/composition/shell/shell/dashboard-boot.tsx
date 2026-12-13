import { useTelecomSpecStore, watchTelecomSpec } from "@dn/telecom/domain/active-telecom-spec";
import { bindTelecomSpecRuntime } from "@dn/telecom/domain/telecom-spec-runtime";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { applySettings, ensurePersistentStorage } from "@/adapters/storage";
import { useSettingsStore } from "@/core/stores/settings-store";

/**
 * Shell-owned boot wire-in (dashboard-shell owns these per FOUNDATION-API.md).
 *
 *  1. `ensurePersistentStorage()` once at startup so the OS will not silently
 *     evict IndexedDB (history, onboarding, query-cache snapshot, achievements)
 *     under storage pressure.
 *  2. `applySettings(...)` whenever the persisted appearance/performance slices
 *     change, turning settings into REAL effects: accent/density/animations →
 *     CSS vars + `data-*` attrs on `<html>` (consumed by the design tokens), and
 *     the clamped runtime performance config the DuckDB pool / virtualization
 *     read. Subscribes to narrow selectors so it only re-applies on real change.
 *
 *  3. The telecom spec file is watched and applied to every query builder, and
 *     cached query results are invalidated whenever its rules change.
 *
 * Renders nothing — it is a side-effect boundary mounted once in the dashboard
 * layout.
 */
export function DashboardBoot() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const unbindRuntime = bindTelecomSpecRuntime();
    // Results computed under the previous spec are stale once its rules change.
    const unsubscribeSpec = useTelecomSpecStore.subscribe((state, previous) => {
      if (state.spec !== previous.spec) {
        void queryClient.invalidateQueries();
      }
    });
    const stopWatching = watchTelecomSpec();
    return () => {
      stopWatching();
      unsubscribeSpec();
      unbindRuntime();
    };
  }, [queryClient]);

  // Pin storage once.
  useEffect(() => {
    void ensurePersistentStorage();
  }, []);

  const theme = useSettingsStore((s) => s.theme);
  const accentColor = useSettingsStore((s) => s.accentColor);
  const density = useSettingsStore((s) => s.density);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const compactNumbers = useSettingsStore((s) => s.compactNumbers);
  const performance = useSettingsStore((s) => s.performance);

  useEffect(() => {
    applySettings({
      appearance: { theme, accentColor, density, animationsEnabled, compactNumbers },
      performance,
    });
  }, [theme, accentColor, density, animationsEnabled, compactNumbers, performance]);

  return null;
}
