import { useDataStore } from "@/core/stores/data-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useMoudirChatStore } from "@/features/data-formulator/store/moudir-chat-store";

/** Baseline Zustand slices so parallel Storybook Vitest runs do not leak state. */
export function resetStoryStores(): void {
  useSettingsStore.setState({ animationsEnabled: false });

  useMoudirChatStore.setState({
    conversations: [],
    activeId: null,
    messages: [],
    followUps: [],
    status: "idle",
    searchTerm: "",
    loadingConversation: false,
    canvasArtifact: null,
    pendingScrollToMessageId: null,
    pendingPrompt: null,
    lastNotice: null,
    activeFilters: [],
  });

  useDataStore.setState({
    datasets: [],
    activeDatasetId: null,
  });
}
