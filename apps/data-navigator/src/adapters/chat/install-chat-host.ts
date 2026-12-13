import { configureMoudirChatHost, type MoudirChatHostPorts } from "@dn/ai-assistant";
import { useMoudirChatStore } from "@dn/ai-assistant/client";
import { dataUrl } from "@dn/documents";
import { loadTelecomReportContextForMoudir } from "@dn/telecom/domain/moudir-report-context";
import { toast } from "sonner";
import { useModelRequiredDialogStore } from "@/adapters/ai/models/model-required-dialog-store";
import { getAppSettingRemote } from "@/adapters/settings/settings-client";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import {
  appendMessageRemote,
  canPersistConversations,
  createConversationRemote,
  deleteConversationRemote,
  getMessagesRemote,
  listConversationsRemote,
  renameConversationRemote,
  searchMessagesRemote,
  setConversationModelRemote,
  setConversationPinnedRemote,
} from "./chat-history-adapter";
import {
  canUseChatSession,
  disposeChatSession,
  generateChatTitle,
  getChatSessionHistory,
  openChatSession,
  preloadChatPrompt,
  sendChatPrompt,
  suggestChatFollowUps,
} from "./chat-session-adapter";
import { installMoudirChatUi } from "./install-chat-ui";
import { tauriOperationsCommandInvoker } from "./operations-chat-adapter";

const environment: MoudirChatHostPorts["environment"] = {
  resolveDefaultDatasetId() {
    const state = useDataStore.getState();
    return state.activeDatasetId ?? (state.datasets.length === 1 ? state.datasets[0].id : null);
  },
  getActiveDatasetId: () => useDataStore.getState().activeDatasetId,
  setActiveDataset: (datasetId) => useDataStore.getState().setActiveDataset(datasetId),
  notify(level, title, options) {
    toast[level](title, options);
  },
  showModelRequiredDialog: (reason) => useModelRequiredDialogStore.getState().show(reason),
  async readSetting(namespace, key) {
    const setting = await getAppSettingRemote<string>(namespace, key);
    return typeof setting.value === "string" ? setting.value : null;
  },
};

function createPorts(): MoudirChatHostPorts {
  return {
    chatSession: {
      isAvailable: (...args) => canUseChatSession(...args),
      openSession: (...args) => openChatSession(...args),
      sendPrompt: (...args) => sendChatPrompt(...args),
      preloadPrompt: (...args) => preloadChatPrompt(...args),
      getSessionHistory: (...args) => getChatSessionHistory(...args),
      generateTitle: (...args) => generateChatTitle(...args),
      suggestFollowUps: (...args) => suggestChatFollowUps(...args),
      disposeSession: (...args) => disposeChatSession(...args),
    },
    chatHistory: {
      canPersist: (...args) => canPersistConversations(...args),
      createConversation: (...args) => createConversationRemote(...args),
      listConversations: (...args) => listConversationsRemote(...args),
      renameConversation: (...args) => renameConversationRemote(...args),
      setConversationPinned: (...args) => setConversationPinnedRemote(...args),
      setConversationModel: (...args) => setConversationModelRemote(...args),
      deleteConversation: (...args) => deleteConversationRemote(...args),
      appendMessage: (...args) => appendMessageRemote(...args),
      getMessages: (...args) => getMessagesRemote(...args),
      searchMessages: (...args) => searchMessagesRemote(...args),
    },
    operations: tauriOperationsCommandInvoker,
    reportContext: {
      loadReportContext: (datasetId) => loadTelecomReportContextForMoudir(datasetId),
    },
    officeExport: {
      toDataUrl: (...args) => dataUrl(...args),
      placeExport(input) {
        const fileId = useDesktopStore.getState().addDesktopFile({
          exportId: input.exportId,
          name: input.name,
          kind: input.kind,
          size: input.size,
          dataUrl: input.dataUrl,
        });
        if (input.kind !== "report") {
          useFoldersStore.getState().addCatalogExport({
            id: input.exportId,
            name: input.name,
            kind: input.kind,
            path: input.name,
            sourceType: "moudir",
            size: input.size,
            createdAt: new Date().toISOString(),
          });
        }
        useMoudirChatStore.getState().openCanvas({
          kind: "document",
          title: input.name,
          fileId,
          exportId: input.exportId,
          format: input.format,
        });
        return fileId;
      },
    },
    environment,
  };
}

let installed = false;

/**
 * Injects the native chat/operations ports into `@dn/ai-assistant`. Idempotent;
 * composition calls it once, and compatibility shims call it on import so the
 * old import paths keep working until consumers reach the package directly.
 */
export function installMoudirChatHost(): void {
  if (installed) return;
  installed = true;
  configureMoudirChatHost(createPorts());
  installMoudirChatUi();
}
