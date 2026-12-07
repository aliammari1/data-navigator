import { useTelecomSpecStore } from "./active-telecom-spec";
import { rebuildCanalGroups } from "./canal-groups";
import { rebuildCanalHierarchy } from "./canal-hierarchy";
import { rebuildOverviewLeafDefinitions } from "./queries";
import { applyEngineSpec } from "./report-engine";
import { applyStatusSpec } from "./status-definitions";
import type { TelecomSpec } from "./telecom-spec-schema";

let appliedSpec: TelecomSpec | null = null;

/**
 * Makes every query builder follow one telecom spec. Order matters: statuses feed
 * the engine, the engine feeds canal groups, groups feed the hierarchy and leaves.
 */
export function applyTelecomSpec(spec: TelecomSpec): void {
  if (spec === appliedSpec) {
    return;
  }
  applyStatusSpec(spec.dailyReport.statuses);
  applyEngineSpec(spec);
  rebuildCanalGroups();
  rebuildCanalHierarchy();
  rebuildOverviewLeafDefinitions();
  appliedSpec = spec;
}

/**
 * Applies the active spec now and on every change, so the spec file stays the single
 * source of truth for reports. Returns the unsubscribe function.
 */
export function bindTelecomSpecRuntime(store = useTelecomSpecStore): () => void {
  applyTelecomSpec(store.getState().spec);
  return store.subscribe((state) => applyTelecomSpec(state.spec));
}
