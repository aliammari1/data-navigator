import { create } from "zustand";

/**
 * Workspace connection mode (user choice at login / Settings → Connection).
 *
 * Offline: no WAN/LAN collaboration egress, no update checks, and Electron blocks
 * renderer requests outside loopback. Online: LAN collab and manual update checks.
 *
 * Mode is kept in sessionStorage only — each new app session starts offline until
 * the user chooses Online at login or in Settings.
 */
export type RuntimeMode = "offline" | "online";

type RuntimeModeState = {
  mode: RuntimeMode;
  setMode: (mode: RuntimeMode) => void;
};

export const useRuntimeMode = create<RuntimeModeState>((set) => ({
  mode: "offline",
  setMode: (mode) => set({ mode }),
}));

export function isCollaborationVisible(mode: RuntimeMode): boolean {
  return mode === "online";
}

/** Workspace is allowed to use LAN collaboration (distinct from `navigator.onLine`). */
export function useCollaborationEnabled(): boolean {
  return useRuntimeMode((state) => isCollaborationVisible(state.mode));
}

const RUNTIME_MODE_STORAGE_KEY = "dn_runtime_mode";
const LEGACY_LOCAL_STORAGE_KEY = "dn_runtime_mode";

function readStoredMode(): RuntimeMode | null {
  if (typeof window === "undefined") return null;
  try {
    const session = sessionStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
    if (session === "online" || session === "offline") return session;
    const legacy = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    if (legacy === "offline") {
      sessionStorage.setItem(RUNTIME_MODE_STORAGE_KEY, "offline");
      localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
      return "offline";
    }
    if (legacy === "online") {
      localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
    }
  } catch {
    /* ignore */
  }
  return null;
}

function writeStoredMode(mode: RuntimeMode): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(RUNTIME_MODE_STORAGE_KEY, mode);
    localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Updates only the renderer copy (store + session storage). Use it while the app is
 * locked, where the native mode switch is refused; the mode is applied natively
 * after a successful sign-in.
 */
export function setLocalRuntimeMode(mode: RuntimeMode): void {
  useRuntimeMode.getState().setMode(mode);
  writeStoredMode(mode);
}

export async function setRuntimeMode(mode: RuntimeMode): Promise<RuntimeMode> {
  if (typeof window !== "undefined") {
    const bridge = (
      window as Window & {
        electronRuntime?: { setMode: (mode: RuntimeMode) => Promise<RuntimeMode> };
      }
    ).electronRuntime;
    if (bridge) {
      try {
        const synced = await bridge.setMode(mode);
        useRuntimeMode.getState().setMode(synced);
        writeStoredMode(synced);
        if (synced === "offline") {
          try {
            const { disconnectLAN } = await import("@/adapters/lan/lan-collab");
            await disconnectLAN();
          } catch {
            /* best-effort LAN teardown */
          }
        }
        return synced;
      } catch (err) {
        console.error("[runtime-mode] failed to set mode on main process:", err);
        throw err;
      }
    }
  }

  setLocalRuntimeMode(mode);
  if (mode === "offline" && typeof window !== "undefined") {
    try {
      const { disconnectLAN } = await import("@/adapters/lan/lan-collab");
      await disconnectLAN();
    } catch {
      /* best-effort LAN teardown */
    }
  }
  return mode;
}

export async function loadRuntimeMode(): Promise<RuntimeMode> {
  if (typeof window === "undefined") return "offline";

  let mode: RuntimeMode = readStoredMode() ?? "offline";

  const bridge = (
    window as Window & {
      electronRuntime?: {
        getMode: () => Promise<RuntimeMode>;
        setMode: (m: RuntimeMode) => Promise<RuntimeMode>;
      };
    }
  ).electronRuntime;

  if (bridge) {
    try {
      const bridgeMode = await bridge.getMode();
      if (mode !== bridgeMode) {
        await bridge.setMode(mode);
      }
    } catch {
      mode = "offline";
    }
  }

  useRuntimeMode.getState().setMode(mode);
  return mode;
}
