"use client";

import type { LucideIcon } from "lucide-react";
import { type ComponentType, createContext, type ReactNode, useContext } from "react";
import type { RestoreResult } from "./backup.js";
import type { BrandingProfile } from "./branding.js";
import type { NotificationCategory, NotifyOptions } from "./notifications.js";
import type { SettingsState } from "./state.js";
import type { StorageCacheNamespaceId, StorageStats } from "./storage-stats.js";

/** Runtime connectivity mode; online unlocks downloads and LAN sessions. */
export type SettingsRuntimeMode = "offline" | "online";

export type SettingsNotificationPermission = "default" | "granted" | "denied" | "unsupported";

/** Selectable interface-sound profile exposed by the host's audio engine. */
export interface SettingsSoundTheme {
  id: string;
  name: string;
  description: string;
}

export interface SettingsModelOption {
  id: string;
  label: string;
  family?: string;
  sizeLabel?: string;
}

export interface SettingsPyodideStatus {
  ready: boolean;
  version: string;
  installPath: string;
  installedBytes: number;
  totalBytes: number;
  missingFiles: readonly string[];
  downloading: boolean;
}

export interface SettingsShortcut {
  id: string;
  combo: string[];
  label: string;
}

export interface SettingsBrandingController {
  branding: BrandingProfile;
  loaded: boolean;
  saveStatus: "ready" | "saving" | "saved" | "error";
  update: (patch: Partial<BrandingProfile>) => void;
  retrySave: () => void;
  setLogoFromFile: (file: File) => Promise<void>;
  clearLogo: () => void;
}

/** A desktop menu page the settings tabs surface. */
export interface SettingsMenuPage {
  id: string;
  label: string;
  icon: LucideIcon;
}

/**
 * Host services the settings screen needs. The portable package owns the screen,
 * tabs and panels; the app binds its stores, router, auth, native bridges and
 * desktop window services here.
 */
export interface SettingsHost {
  /** Subscribes to the host's persisted preferences store with a selector. */
  useSettings: <T>(selector: (state: SettingsState) => T) => T;
  navigation: {
    useRouter: () => { replace: (href: string) => void; refresh: () => void };
    useSearchParams: () => URLSearchParams;
    Link: ComponentType<{ href: string; children: ReactNode }>;
  };
  desktop: {
    ScreenLoading: ComponentType<{ label: string; className?: string }>;
    useWindowId: () => string | null;
    useRegisterPages: (
      windowId: string | null,
      pages: SettingsMenuPage[],
      activeId: string,
    ) => void;
    useAppCommands: (app: string, commands: Record<string, (payload?: unknown) => void>) => void;
  };
  account: {
    useSession: () => {
      isPending: boolean;
      data: { user: { email: string; name?: string | null } } | null;
    };
    changePassword: (input: { currentPassword: string; newPassword: string }) => Promise<unknown>;
    lockApp: () => Promise<void>;
    logout: () => Promise<void>;
    /** Collaboration display name shared by comments, presence and audits. */
    useDisplayName: () => { username: string; setUsername: (name: string) => void };
  };
  runtime: {
    useMode: () => SettingsRuntimeMode;
    setMode: (mode: SettingsRuntimeMode) => Promise<SettingsRuntimeMode>;
    useCollaborationEnabled: () => boolean;
    /** Renders children only while online; offers a switch otherwise. */
    OnlineModeGate: ComponentType<{ children: ReactNode; inline?: boolean }>;
  };
  notifications: {
    permission: () => SettingsNotificationPermission;
    requestPermission: () => Promise<SettingsNotificationPermission>;
    notify: (category: NotificationCategory, message: string, options?: NotifyOptions) => boolean;
    sound: {
      themes: SettingsSoundTheme[];
      isEnabled: () => boolean;
      setEnabled: (enabled: boolean) => void;
      subscribeEnabled: (listener: () => void) => () => void;
      getTheme: () => string;
      setTheme: (id: string) => void;
      subscribeTheme: (listener: () => void) => () => void;
      previewTheme: (id: string) => void;
      play: (kind: "pop" | "send" | "reaction" | "join" | "unmute") => void;
    };
  };
  storage: {
    ensurePersistent: () => Promise<unknown>;
    readStats: () => Promise<StorageStats>;
    clearCache: (id: StorageCacheNamespaceId) => Promise<void>;
    downloadBackup: () => Promise<void>;
    restoreBackup: (file: File) => Promise<RestoreResult>;
  };
  ai: {
    useSelectedModel: () => { modelId: string | null; setModelId: (id: string) => void };
    loadModels: () => Promise<{ providerLabel: string; models: SettingsModelOption[] }>;
    ModelDownloadPanel: ComponentType;
  };
  moudir: {
    pyodide: {
      getStatus: () => Promise<SettingsPyodideStatus | null>;
      download: () => Promise<SettingsPyodideStatus | null>;
      cancel: () => Promise<void>;
      onProgress: (
        callback: (progress: { file: string; received: number; total: number }) => void,
      ) => () => void;
    };
    remote: {
      isAvailable: () => boolean;
      get: <T>(
        namespace: string,
        key: string,
      ) => Promise<{ value: T | null; updatedAt: string | null }>;
      put: (namespace: string, key: string, value: unknown) => Promise<string | null>;
    };
  };
  updates: {
    /** Desktop update bridge, or `undefined` when the shell cannot check for updates. */
    bridge: () =>
      | {
          checkForUpdates: () => Promise<{
            currentVersion: string;
            latestVersion: string;
            available: boolean;
            releaseUrl: string;
          }>;
          openUpdate: (url: string) => Promise<void>;
        }
      | undefined;
  };
  useBranding: () => SettingsBrandingController;
  shortcuts: {
    list: SettingsShortcut[];
    formatKey: (token: string) => string;
  };
}

const SettingsHostContext = createContext<SettingsHost | null>(null);

/** Supplies the host bindings to the settings screen and panels beneath it. */
export function SettingsHostProvider({
  host,
  children,
}: {
  host: SettingsHost;
  children: ReactNode;
}) {
  return <SettingsHostContext.Provider value={host}>{children}</SettingsHostContext.Provider>;
}

export function useSettingsHost(): SettingsHost {
  const host = useContext(SettingsHostContext);
  if (!host) {
    throw new Error("Settings panels must render inside SettingsHostProvider.");
  }
  return host;
}
