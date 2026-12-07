import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import type { WorkspaceRevealState } from "../shell/first-import-journey.js";

/**
 * Durable shell layout state.
 *
 * Previously the sidebar `collapsed` state was ephemeral `useState` in
 * `DashboardLayout` / `DashboardClientShell`, so every reload reset the
 * workspace layout even though `settings-store` already had durable offline
 * storage. This persists it through the same `createDrizzleStorage`
 * write-through adapter (SQLite + localStorage warm copy) under a dedicated
 * `shell` namespace, so layout survives reloads offline.
 */

export interface ShellState {
  sidebarCollapsed: boolean;
  /**
   * Desktop mode turns the `/dashboard` home into a Puter-style windowed
   * workspace (the default). Toggling off restores the classic sidebar shell.
   */
  desktopMode: boolean;
  /** Ephemeral first-import journey — not persisted. */
  workspaceReveal: WorkspaceRevealState | null;

  setSidebarCollapsed: (value: boolean) => void;
  toggleSidebar: () => void;
  setDesktopMode: (value: boolean) => void;
  toggleDesktopMode: () => void;
  beginWorkspaceReveal: (destinationPath: string) => void;
  setWorkspaceRevealPhase: (phase: WorkspaceRevealState["phase"]) => void;
  clearWorkspaceReveal: () => void;
}

/** Host bindings for the shell store, supplied once by the app. */
export interface ShellStoreHost {
  /** Persist key (frozen: `data-navigator-shell`). */
  storageKey: string;
  /** Write-through persistence adapter for the `shell` namespace. */
  storage: StateStorage;
}

/** Builds the shell layout store. The app calls this once and owns the singleton. */
export function createShellStore(host: ShellStoreHost) {
  const useShellStore = create<ShellState>()(
    persist(
      (set) => ({
        sidebarCollapsed: false,
        desktopMode: true,
        workspaceReveal: null,

        setSidebarCollapsed: (value) => set({ sidebarCollapsed: value }),
        toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
        setDesktopMode: (value) => set({ desktopMode: value }),
        toggleDesktopMode: () => set((s) => ({ desktopMode: !s.desktopMode })),
        beginWorkspaceReveal: (destinationPath) =>
          set({ workspaceReveal: { phase: "celebrating", destinationPath } }),
        setWorkspaceRevealPhase: (phase) =>
          set((s) =>
            s.workspaceReveal ? { workspaceReveal: { ...s.workspaceReveal, phase } } : {},
          ),
        clearWorkspaceReveal: () => set({ workspaceReveal: null }),
      }),
      {
        name: host.storageKey,
        version: 1,
        storage: createJSONStorage(() => host.storage),
        partialize: (s) => ({
          sidebarCollapsed: s.sidebarCollapsed,
          desktopMode: s.desktopMode,
        }),
      },
    ),
  );

  const useShellActions = () =>
    useShellStore(
      useShallow((s) => ({
        setSidebarCollapsed: s.setSidebarCollapsed,
        toggleSidebar: s.toggleSidebar,
        setDesktopMode: s.setDesktopMode,
        toggleDesktopMode: s.toggleDesktopMode,
        beginWorkspaceReveal: s.beginWorkspaceReveal,
        clearWorkspaceReveal: s.clearWorkspaceReveal,
      })),
    );
  return { useShellStore, useShellActions };
}
