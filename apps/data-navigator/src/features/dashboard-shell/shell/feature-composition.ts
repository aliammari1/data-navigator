import { InMemoryCollaborationService } from "@dn/collaboration";
import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
import { catalogPluginDescriptor } from "@dn/data-catalog/plugin";
import { importPluginDescriptor } from "@dn/data-import/plugin";
import { settingsPluginDescriptor } from "@dn/settings/plugin";
import { create } from "zustand";
import {
  type ComposedFeatures,
  createFeatureComposition,
  FeatureCompositionSeam,
} from "@/composition";

/**
 * Zustand store to enable/disable composed features dynamically (e.g. in tests or feature toggles).
 */
export interface FeatureCompositionState {
  enabledFeatures: Record<string, boolean>;
  setFeatureEnabled: (featureId: string, enabled: boolean) => void;
  reset: () => void;
}

const DEFAULT_ENABLED_FEATURES: Record<string, boolean> = {
  [collaborationPluginDescriptor.id]: true,
  [settingsPluginDescriptor.id]: true,
  [catalogPluginDescriptor.id]: true,
  [importPluginDescriptor.id]: true,
};

export const useFeatureCompositionStore = create<FeatureCompositionState>((set) => ({
  enabledFeatures: { ...DEFAULT_ENABLED_FEATURES },
  setFeatureEnabled: (featureId, enabled) =>
    set((state) => ({
      enabledFeatures: {
        ...state.enabledFeatures,
        [featureId]: enabled,
      },
    })),
  reset: () => set({ enabledFeatures: { ...DEFAULT_ENABLED_FEATURES } }),
}));

/**
 * Production host feature composition seam.
 * Binds available plugins and host services.
 */
export const hostFeatureComposition: FeatureCompositionSeam = createFeatureComposition({
  plugins: [
    collaborationPluginDescriptor,
    settingsPluginDescriptor,
    catalogPluginDescriptor,
    importPluginDescriptor,
  ],
  services: {
    collaborationService: new InMemoryCollaborationService(),
  },
});

let cachedComposed: ComposedFeatures | null = null;

export function getComposedFeatures(): ComposedFeatures {
  if (!cachedComposed) {
    cachedComposed = hostFeatureComposition.compose();
  }
  return cachedComposed;
}

/**
 * Checks whether a given feature plugin is available and enabled in composition.
 */
export function isFeatureAvailable(featureId: string): boolean {
  try {
    const storeState = useFeatureCompositionStore.getState();
    if (storeState.enabledFeatures[featureId] === false) {
      return false;
    }

    const plugins = hostFeatureComposition.getPlugins();
    const hasPlugin = plugins.some((p) => p.id === featureId);
    if (!hasPlugin) return false;

    const { valid, missingByPlugin } = hostFeatureComposition.validateDependencies();
    if (!valid && missingByPlugin[featureId]?.length) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * React hook to reactively track whether a feature is available and enabled.
 */
export function useFeatureAvailability(featureId: string): boolean {
  const storeEnabled = useFeatureCompositionStore(
    (state) => state.enabledFeatures[featureId] !== false,
  );
  if (!storeEnabled) return false;
  return isFeatureAvailable(featureId);
}
