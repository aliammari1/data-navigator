import { create } from "zustand";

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

const RUNTIME_MODE_STORAGE_KEY = "dn_runtime_mode";

export async function setRuntimeMode(mode: RuntimeMode): Promise<RuntimeMode> {
  useRuntimeMode.getState().setMode(mode);
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(RUNTIME_MODE_STORAGE_KEY, mode);
    } catch {}
  }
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
        return synced;
      } catch {}
    }
  }
  return mode;
}

export async function loadRuntimeMode(): Promise<RuntimeMode> {
  if (typeof window === "undefined") return "offline";
  let stored: RuntimeMode | null = null;
  if (typeof localStorage !== "undefined") {
    try {
      const val = localStorage.getItem(RUNTIME_MODE_STORAGE_KEY);
      if (val === "online" || val === "offline") stored = val;
    } catch {}
  }

  const bridge = (
    window as Window & {
      electronRuntime?: {
        getMode: () => Promise<RuntimeMode>;
        setMode: (m: RuntimeMode) => Promise<RuntimeMode>;
      };
    }
  ).electronRuntime;

  let mode: RuntimeMode = "offline";
  if (bridge) {
    try {
      const bridgeMode = await bridge.getMode();
      if (bridgeMode === "offline" && stored === "online") {
        await bridge.setMode("online").catch(() => {});
        mode = "online";
      } else {
        mode = bridgeMode;
      }
    } catch {
      mode = stored === "online" ? "online" : "offline";
    }
  } else {
    mode = stored === "online" ? "online" : "offline";
  }

  useRuntimeMode.getState().setMode(mode);
  return mode;
}
