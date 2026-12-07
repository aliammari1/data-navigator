import { createShellStore } from "@dn/desktop";
import { createDrizzleStorage, STORAGE_KEYS } from "@/adapters/storage";

export type { ShellState } from "@dn/desktop";

/**
 * The single shell layout store instance. Store logic lives in `@dn/desktop`; the app binds the
 * frozen `data-navigator-shell` key and write-through storage.
 */
export const { useShellStore, useShellActions } = createShellStore({
  storageKey: STORAGE_KEYS.shell,
  storage: createDrizzleStorage({ namespace: "shell" }),
});
