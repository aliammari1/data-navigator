import { DataImportScreen, type ImportScreenHost } from "@dn/data-import/screens";
import { JOURNEY_EASE } from "@dn/desktop";
import { useAppCommands } from "@dn/desktop/app-commands";
import { WINDOW_DROP_EVENT } from "@dn/desktop/dnd";
import { useWindowId } from "@dn/desktop/ui";
import { isTelecomDataset } from "@dn/telecom/domain/dataset-detection";
import { logout } from "@/adapters/auth/auth-ipc-client";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import {
  getDroppedFilePaths,
  isElectron,
  listLocalFilesRecursive,
  openFileDialog,
} from "@/adapters/electron/electron-fs";
import {
  announceFileDrop,
  isConnected,
  readLANSettings,
  readSharedFileDrop,
  subscribeLAN,
  subscribeLANRoom,
} from "@/adapters/lan/lan-collab";
import { useHostRouter } from "@/adapters/routing/host-navigation";
import { useCollaborationEnabled } from "@/adapters/runtime-mode";
import { useFirstImportOnboardingChrome } from "@/composition/shell/shell/use-first-import-onboarding-chrome";
import { useImportScreenLayout } from "@/composition/shell/shell/use-import-screen-layout";
import { useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useDataStore } from "@/core/stores/data-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useShellStore } from "@/core/stores/shell-store";
import { importIngest } from "./ingest";

function subscribeNativeFileDrop(callback: (paths: string[]) => void) {
  return window.electronFS?.onFileDrop?.(callback);
}

function useImportHost(): ImportScreenHost {
  const access = useDashboardAccess();
  const { addDataset, setActiveDataset } = useDataStore();
  const router = useHostRouter();
  const beginWorkspaceReveal = useShellStore((state) => state.beginWorkspaceReveal);
  const setAppContext = useAppContextStore((state) => state.setContext);
  const addActivity = useActivityStore((state) => state.addEvent);
  const collaborationEnabled = useCollaborationEnabled();
  const windowId = useWindowId();
  const chromelessShell = useFirstImportOnboardingChrome();
  const { layout: importLayout, journeyActive } = useImportScreenLayout();
  const animationsEnabled = useSettingsStore((state) => state.animationsEnabled);
  return {
    ingest: importIngest,
    access,
    addDataset,
    setActiveDataset,
    router,
    beginWorkspaceReveal,
    setAppContext,
    addActivity,
    collaborationEnabled,
    windowId,
    chromelessShell,
    importLayout,
    journeyActive,
    animationsEnabled,
    journeyEase: [...JOURNEY_EASE],
    getDatasetState: useDataStore.getState,
    isTelecomDataset,
    isElectron,
    openFileDialog,
    listLocalFilesRecursive,
    getDroppedFilePaths,
    subscribeNativeFileDrop,
    windowDropEvent: WINDOW_DROP_EVENT,
    announceFileDrop,
    isConnected,
    readLANSettings,
    readSharedFileDrop,
    subscribeLAN,
    subscribeLANRoom,
    logout,
    useAppCommands,
  };
}

/** Connect native ingestion, LAN and navigation to the portable importer UI. */
export default function HostedDataImportScreen() {
  return <DataImportScreen useHost={useImportHost} />;
}
