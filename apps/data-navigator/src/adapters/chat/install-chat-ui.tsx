import { configureMoudirChatUi, type MoudirChatUiPorts } from "@dn/ai-assistant";
import { DEFAULT_GGUF_MODEL } from "@dn/ai-engine";
import { copyTextToClipboard } from "@dn/collaboration/crdt";
import { useAppCommands } from "@dn/desktop/app-commands";
import { readDrag, WINDOW_DROP_EVENT } from "@dn/desktop/dnd";
import { useWindowId } from "@dn/desktop/ui";
import type { ComponentProps } from "react";
import { useModelStatus } from "@/adapters/ai/models";
import { useModelRequiredDialogStore } from "@/adapters/ai/models/model-required-dialog-store";
import { useAIRuntimeStore } from "@/adapters/ai/provider";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import {
  cancelPyodideDownload,
  downloadPyodide,
  getPyodideStatus,
  onPyodideDownloadProgress,
  usePyodideSandbox,
} from "@/adapters/pyodide/pyodide-client";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { MoudirCanvas } from "@/components/moudir-chat/moudir-canvas";
import { OnlineModeGate } from "@/components/shared/online-mode-gate";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { useActiveDatasetId, useDataStore, useDatasets } from "@/core/stores/data-store";
import { useEnableMoudirSandbox } from "@/core/stores/settings-store";

function createUiPorts(): MoudirChatUiPorts {
  return {
    datasets: {
      useActiveDatasetId: () => useActiveDatasetId(),
      useDatasets: () => useDatasets(),
      getState: () => {
        const { activeDatasetId, datasets } = useDataStore.getState();
        return { activeDatasetId, datasets };
      },
      setActiveDataset: (datasetId) => useDataStore.getState().setActiveDataset(datasetId),
    },
    models: {
      useActiveModel: () => {
        const model = useAIRuntimeStore((s) => s.model);
        const setModel = useAIRuntimeStore((s) => s.setModel);
        return { model, setModel };
      },
      useModelStatus: () => useModelStatus(),
      useIsOnline: () => useRuntimeMode((s) => s.mode) === "online",
      showModelRequiredDialog: (reason) => useModelRequiredDialogStore.getState().show(reason),
      defaultModel: DEFAULT_GGUF_MODEL,
    },
    queries: { runReadOnlyQuery: (sql) => runReadOnlyQuery(sql) },
    dashboard: {
      useChartPinning: () => {
        const pin = useDashboardHistoryStore((s) => s.doPinFormulatorWidget);
        const unpin = useDashboardHistoryStore((s) => s.doUnpinFormulatorWidget);
        return { pin, unpin };
      },
    },
    settings: { useEnableSandbox: () => useEnableMoudirSandbox() },
    clipboard: { copyText: (text) => copyTextToClipboard(text) },
    pyodide: {
      getStatus: () => getPyodideStatus(),
      download: () => downloadPyodide(),
      cancelDownload: () => cancelPyodideDownload(),
      onDownloadProgress: (callback) => onPyodideDownloadProgress(callback),
      useSandbox: () => usePyodideSandbox(),
    },
    desktop: {
      useWindowId: () => useWindowId(),
      useAppCommands: (appId, handlers, options) => useAppCommands(appId, handlers, options),
      readDrag: (event) => readDrag(event),
      get windowDropEvent() {
        return WINDOW_DROP_EVENT;
      },
      Canvas: (props) => <MoudirCanvas {...props} />,
    },
    OnlineModeGate: (props: ComponentProps<MoudirChatUiPorts["OnlineModeGate"]>) => (
      <OnlineModeGate {...props} />
    ),
  };
}

/** Injects the host UI surface (stores, desktop shell, Pyodide) into the chat components. */
export function installMoudirChatUi(): void {
  configureMoudirChatUi(createUiPorts());
}
