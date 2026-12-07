/**
 * Host bindings for the portable settings screen: preferences store, router,
 * desktop window services, auth, runtime mode, native bridges and notifications.
 */
import {
  ACOUSTIC_THEMES,
  type AcousticThemeId,
  getAcousticTheme,
  isCollabSoundEnabled,
  playCollabSound,
  previewAcousticTheme,
  setAcousticTheme,
  setCollabSoundEnabled,
  subscribeAcousticTheme,
  subscribeCollabSound,
} from "@dn/collaboration/client";
import { useAppCommands, useRegisterPages } from "@dn/desktop/app-commands";
import { ScreenLoading, useWindowId } from "@dn/desktop/ui";
import {
  SettingsScreen as PortableSettingsScreen,
  type SettingsHost,
  SettingsHostProvider,
} from "@dn/settings/ui";
import { pickDefaultProvider, useAIRuntimeStore } from "@/adapters/ai/provider";
import { useSession } from "@/adapters/auth/auth-client";
import { changePassword, lockApp, logout } from "@/adapters/auth/auth-ipc-client";
import {
  notificationPermission,
  requestNotificationPermission,
} from "@/adapters/notifications/permission";
import {
  cancelPyodideDownload,
  downloadPyodide,
  getPyodideStatus,
  onPyodideDownloadProgress,
} from "@/adapters/pyodide/pyodide-client";
import { HrefLink, useHostRouter, useHostSearchParams } from "@/adapters/routing/host-navigation";
import { setRuntimeMode, useCollaborationEnabled, useRuntimeMode } from "@/adapters/runtime-mode";
import { notify } from "@/adapters/settings/notifications";
import {
  downloadSettingsBackup,
  restoreSettingsFromFile,
} from "@/adapters/settings/settings-backup";
import {
  canUseSettingsApi,
  getAppSettingRemote,
  putAppSettingRemote,
} from "@/adapters/settings/settings-client";
import { clearCacheNamespace, readStorageStats } from "@/adapters/settings/storage-stats";
import { ensurePersistentStorage } from "@/adapters/storage";
import { ModelDownloadPanel } from "@/components/shared/model-download-panel";
import { OnlineModeGate } from "@/components/shared/online-mode-gate";
import { APP_SHORTCUTS, formatKey } from "@/composition/shell/shell/shortcuts";
import { useBranding } from "@/core/branding/use-branding";
import { useCollabHubStore } from "@/core/stores/collab-hub-store";
import { useSettingsStore } from "@/core/stores/settings-store";

type ElectronRuntimeBridge = ReturnType<SettingsHost["updates"]["bridge"]>;

/** Exported for tests that mount individual panels against the real stores. */
export const settingsHost: SettingsHost = {
  useSettings: (selector) => useSettingsStore(selector),
  navigation: { useRouter: useHostRouter, useSearchParams: useHostSearchParams, Link: HrefLink },
  desktop: { ScreenLoading, useWindowId, useRegisterPages, useAppCommands },
  account: {
    useSession,
    changePassword,
    lockApp,
    logout,
    useDisplayName: () => ({
      username: useCollabHubStore.use.username(),
      setUsername: useCollabHubStore.use.setUsername(),
    }),
  },
  runtime: {
    useMode: () => useRuntimeMode((state) => state.mode),
    setMode: (mode) => setRuntimeMode(mode),
    useCollaborationEnabled: () => useCollaborationEnabled(),
    OnlineModeGate,
  },
  notifications: {
    permission: notificationPermission,
    requestPermission: requestNotificationPermission,
    notify,
    sound: {
      themes: ACOUSTIC_THEMES,
      isEnabled: isCollabSoundEnabled,
      setEnabled: setCollabSoundEnabled,
      subscribeEnabled: subscribeCollabSound,
      getTheme: getAcousticTheme,
      setTheme: (id) => setAcousticTheme(id as AcousticThemeId),
      subscribeTheme: subscribeAcousticTheme,
      previewTheme: (id) => previewAcousticTheme(id as AcousticThemeId),
      play: playCollabSound,
    },
  },
  storage: {
    ensurePersistent: ensurePersistentStorage,
    readStats: readStorageStats,
    clearCache: clearCacheNamespace,
    downloadBackup: downloadSettingsBackup,
    restoreBackup: restoreSettingsFromFile,
  },
  ai: {
    useSelectedModel: () => ({
      modelId: useAIRuntimeStore((state) => state.model),
      setModelId: useAIRuntimeStore((state) => state.setModel),
    }),
    loadModels: async () => {
      const provider = await pickDefaultProvider();
      return { providerLabel: provider.label, models: await provider.listModels().catch(() => []) };
    },
    ModelDownloadPanel,
  },
  moudir: {
    pyodide: {
      getStatus: getPyodideStatus,
      download: downloadPyodide,
      cancel: cancelPyodideDownload,
      onProgress: onPyodideDownloadProgress,
    },
    remote: { isAvailable: canUseSettingsApi, get: getAppSettingRemote, put: putAppSettingRemote },
  },
  updates: {
    bridge: () =>
      typeof window === "undefined"
        ? undefined
        : (window as Window & { electronRuntime?: ElectronRuntimeBridge }).electronRuntime,
  },
  useBranding,
  shortcuts: { list: APP_SHORTCUTS, formatKey },
};

export default function SettingsScreen() {
  return (
    <SettingsHostProvider host={settingsHost}>
      <PortableSettingsScreen />
    </SettingsHostProvider>
  );
}
