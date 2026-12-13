import { ModelStatusPill as PackageModelStatusPill } from "@dn/ai-assistant/ai-elements/model-status-pill";
import { HrefLink } from "@/adapters/routing/host-navigation";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { OnlineModeGate } from "@/components/shared/online-mode-gate";
import { useModelStatus } from "@/composition/shell/shell/use-model-status";

/**
 * App binding of the `@dn/ai-assistant` model pill: live model status, runtime online mode, the
 * online-only gate (toast + mode switch) and the router link to the AI settings tab.
 */
export function ModelStatusPill({ canAccessSettings = true }: { canAccessSettings?: boolean }) {
  const status = useModelStatus();
  const isOnline = useRuntimeMode((state) => state.mode === "online");
  return (
    <PackageModelStatusPill
      status={status}
      isOnline={isOnline}
      OnlineModeGate={OnlineModeGate}
      SettingsLink={HrefLink}
      canAccessSettings={canAccessSettings}
    />
  );
}
