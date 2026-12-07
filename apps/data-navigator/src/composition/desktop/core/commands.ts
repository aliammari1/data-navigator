import {
  type CommandResult,
  type ResolveCommandsOptions,
  resolveCommands as resolveCommandsWith,
} from "@dn/desktop/ui";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { LAUNCHER_APPS } from "@/composition/desktop/core/app-registry";
import { askMoudir } from "@/composition/desktop/core/moudir-bridge";
import { useDesktopStore } from "@/core/stores/desktop-store";

export type { CommandKind, CommandResult, ResolveCommandsOptions } from "@dn/desktop/ui";
export { tryEvalMath } from "@dn/desktop/ui";

/**
 * App binding of the `@dn/desktop` command resolver: the plugin-aware launcher registry, runtime
 * mode, the singleton desktop store snapshot and the Moudir bridge.
 */
export function resolveCommands(query: string, options?: ResolveCommandsOptions): CommandResult[] {
  return resolveCommandsWith(
    query,
    {
      launcherApps: LAUNCHER_APPS,
      isOnline: () => useRuntimeMode.getState().mode === "online",
      getDesktopState: () => useDesktopStore.getState(),
      askMoudir,
    },
    options,
  );
}
