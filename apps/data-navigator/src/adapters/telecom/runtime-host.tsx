import { TabCollabTrigger } from "@dn/collaboration/ui";
import {
  type TelecomOfficeBridge,
  type TelecomVersionsBridge,
  telecomRuntimeHost,
} from "@dn/telecom/ui/host-runtime-ports";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { listRegisteredDatasets } from "@/adapters/duckdb/duckdb";
import {
  deleteLocalDataset,
  exportDatasetSnapshotFile,
  listLocalDatasets,
} from "@/adapters/duckdb/duckdb-fs";
import { saveFileDialog } from "@/adapters/electron/electron-fs";
import { HrefLink, useHostPathname, useHostRouter } from "@/adapters/routing/host-navigation";
import { useActiveDataset, useDatasets, useSetActiveDataset } from "@/core/queries/datasets";
import { queryKeys } from "@/core/queries/keys";
import { useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useDataStore } from "@/core/stores/data-store";
import { useTelecomStore } from "./session-store";

/** Native bridges the desktop shell installs on `window`; absent in plain browsers. */
type NativeBridgeWindow = Window & {
  tauriDuckdbVersions?: TelecomVersionsBridge;
  tauriOffice?: TelecomOfficeBridge;
};

telecomRuntimeHost.bind({
  useNavigation: () => {
    const router = useHostRouter();
    const pathname = useHostPathname();
    return { pathname, push: router.push };
  },
  Link: HrefLink,
  TabCollabTrigger,
  useAccess: useDashboardAccess,
  useDatasets: () => useDatasets().data ?? [],
  useActiveDatasetId: () => useActiveDataset().data?.id ?? null,
  useSetActiveDataset: () => useSetActiveDataset().mutate,
  recordActivity: (event) => useActivityStore.getState().addEvent(event),
  useSyncSession: () => {
    const setSession = useTelecomSessionStore((state) => state.setSession);
    const setContext = useAppContextStore((state) => state.setContext);
    return {
      setSession,
      setContext: ({ datasetId, tableName }) =>
        setContext({
          activeDomain: "telecom",
          activeDatasetId: datasetId,
          activeTableName: tableName,
        }),
    };
  },
  exportDatasetSnapshot: exportDatasetSnapshotFile,
  listLocalDatasets,
  useRemoveLocalDataset: () => {
    const queryClient = useQueryClient();
    return useCallback(
      async (datasetId) => {
        await deleteLocalDataset(datasetId);
        const store = useDataStore.getState();
        store.removeDataset(datasetId);
        const remaining = await listRegisteredDatasets().catch(() => []);
        store.replaceDatasetsFromCatalog(remaining);

        const session = useTelecomSessionStore.getState();
        session.setSession({ tableName: "", fileName: "", reportDate: "" });
        session.setTableName("");
        useTelecomStore.getState().resetSession();

        queryClient.removeQueries({ queryKey: ["telecom"] });
        queryClient.removeQueries({ queryKey: ["datasets"] });
        queryClient.removeQueries({ queryKey: queryKeys.datasets.all() });
        await queryClient.invalidateQueries();
        return remaining.length;
      },
      [queryClient],
    );
  },
  nativeBridges: () => {
    const bridges = window as NativeBridgeWindow;
    return { versions: bridges.tauriDuckdbVersions, office: bridges.tauriOffice };
  },
  pickSavePath: saveFileDialog,
});
