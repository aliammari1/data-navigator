/**
 * Host bindings for the portable Moudir mascot: router, theme, workspace data,
 * access-filtered navigation and the assistant chat store.
 */
import { useMoudirChatStore } from "@dn/ai-assistant/client";
import { MoudirGlanceCard } from "@dn/ai-assistant/components";
import {
  type MascotGlanceProps,
  type MascotHost,
  MascotHostProvider,
  type MascotUser,
  MoudirMascot as PortableMoudirMascot,
} from "@dn/desktop/ui";
import { formatPeriodLabel } from "@dn/telecom/domain/period-utils";
import { useTelecomTimeStore } from "@dn/telecom/domain/telecom-time-store";
import { useTheme } from "next-themes";
import { useMemo } from "react";
import { useDashboardAccess } from "@/adapters/auth/dashboard-access";
import { isSupportedImportPath } from "@/adapters/import/import-pipeline";
import { useHostPathname, useHostRouter } from "@/adapters/routing/host-navigation";
import {
  ALL_ITEMS,
  filterNavItemsForGuestPermissions,
  guestNavAccessRole,
  navItemVisibleForRole,
} from "@/composition/shell/nav/nav-config";
import { useDataStore } from "@/core/stores/data-store";

function useChatSummary() {
  const status = useMoudirChatStore((state) => state.status);
  const messages = useMoudirChatStore((state) => state.messages);
  const activeFilters = useMoudirChatStore((state) => state.activeFilters);
  const pendingQuestions = useMemo(
    () =>
      messages.reduce(
        (count, message) =>
          message.role === "assistant"
            ? count +
              (message.parts ?? []).filter((part) => part.kind === "clarification" && !part.answer)
                .length
            : count,
        0,
      ),
    [messages],
  );
  return {
    status,
    busy: status === "streaming" || status === "loading-model",
    pendingQuestions,
    activeFilters,
  };
}

function GlanceCard({ side, scopeLabel, onOpenChat, onAnswered }: MascotGlanceProps) {
  const status = useMoudirChatStore((state) => state.status);
  const messages = useMoudirChatStore((state) => state.messages);
  const { pendingQuestions } = useChatSummary();
  return (
    <MoudirGlanceCard
      status={status}
      messages={messages}
      pendingQuestions={pendingQuestions}
      side={side}
      scopeLabel={scopeLabel}
      onOpenChat={onOpenChat}
      onStop={() => useMoudirChatStore.getState().cancel()}
      onAnswerClarification={(messageId, question, answer) => {
        void useMoudirChatStore.getState().answerClarification(messageId, question, answer);
        onAnswered();
      }}
    />
  );
}

function useDestinations(user?: MascotUser) {
  const { role } = useDashboardAccess();
  const isGuest = user?.isGuest === true;
  return useMemo(() => {
    const navRole = isGuest ? guestNavAccessRole(user?.permissions) : role;
    const base = ALL_ITEMS.filter(
      (item) => !item.children && item.href !== "/dashboard/collaborative",
    ).filter((item) => navItemVisibleForRole(item, navRole));
    const visible = isGuest ? filterNavItemsForGuestPermissions(base, user?.permissions) : base;
    const seen = new Set<string>();
    return visible.filter((item) => {
      if (seen.has(item.href)) {
        return false;
      }
      seen.add(item.href);
      return true;
    });
  }, [isGuest, role, user?.permissions]);
}

/** Exported for tests that mount the mascot or its hooks against the real stores. */
export const mascotHost: MascotHost = {
  usePathname: useHostPathname,
  useRouter: useHostRouter,
  useTheme,
  useDatasets: () => ({
    datasets: useDataStore((state) => state.datasets),
    activeDatasetId: useDataStore((state) => state.activeDatasetId),
    setActiveDataset: useDataStore((state) => state.setActiveDataset),
  }),
  usePeriodLabel: () => {
    const periodRange = useTelecomTimeStore((state) => state.periodRange);
    return useMemo(() => (periodRange ? formatPeriodLabel(periodRange) : null), [periodRange]);
  },
  useCanUpload: () => useDashboardAccess().permissions.canUpload,
  useDestinations,
  isSupportedImportPath,
  chat: {
    useSummary: useChatSummary,
    setPendingPrompt: (prompt) => useMoudirChatStore.getState().setPendingPrompt(prompt),
    newConversation: () => {
      void useMoudirChatStore.getState().newConversation();
    },
    GlanceCard,
  },
};

export function MoudirMascot({ user }: { user?: MascotUser }) {
  return (
    <MascotHostProvider host={mascotHost}>
      <PortableMoudirMascot user={user} />
    </MascotHostProvider>
  );
}
