import { DataImportScreen, type ImportScreenHost } from "@dn/data-import/screens";
import { JOURNEY_EASE } from "@dn/desktop";
import { useAppCommands } from "@dn/desktop/app-commands";
import { WINDOW_DROP_EVENT } from "@dn/desktop/dnd";
import { useWindowId } from "@dn/desktop/ui";
import { isTelecomDataset } from "@dn/telecom/domain/dataset-detection";
import { useCallback } from "react";
import { logout } from "@/adapters/auth/auth-ipc-client";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import {
  getDroppedFilePaths,
  isDesktop,
  listLocalFilesRecursive,
  openFileDialog,
} from "@/adapters/desktop/desktop-fs";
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
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useShellStore } from "@/core/stores/shell-store";
import { importIngest } from "./ingest";

function subscribeNativeFileDrop(callback: (paths: string[]) => void) {
  return window.desktopFS?.onFileDrop?.(callback);
}

function isWorkspaceEmpty() {
  return useDataStore.getState().datasets.length === 0;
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
  const onImportComplete = useCallback(
    (firstImport: boolean) => {
      const { datasets, activeDatasetId } = useDataStore.getState();
      const active = datasets.find((dataset) => dataset.id === activeDatasetId);
      const telecom = active && isTelecomDataset(active);
      if (windowId) {
        useDesktopStore.getState().openApp(telecom ? "telecom" : "folders");
        return;
      }
      const destination = telecom ? "/dashboard/telecom-report" : "/dashboard/folders";
      if (firstImport) {
        beginWorkspaceReveal(destination);
      } else {
        router.push(destination);
      }
    },
    [beginWorkspaceReveal, router, windowId],
  );
  const chromelessShell = useFirstImportOnboardingChrome();
  const { layout: importLayout, journeyActive } = useImportScreenLayout();
  const animationsEnabled = useSettingsStore((state) => state.animationsEnabled);
  return {
    ingest: importIngest,
    access,
    addDataset,
    setActiveDataset,
    router,
    onImportComplete,
    setAppContext,
    addActivity,
    collaborationEnabled,
    windowId,
    chromelessShell,
    importLayout,
    journeyActive,
    animationsEnabled,
    journeyEase: [...JOURNEY_EASE],
    isWorkspaceEmpty,
    isDesktop,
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
