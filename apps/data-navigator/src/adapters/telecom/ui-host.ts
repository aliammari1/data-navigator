import { telecomAiHost, telecomThemeHost, telecomWidgetHost } from "@dn/telecom/ui/host-ui-ports";
import { useAI } from "@/adapters/ai/provider";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { type DesktopWidget, useWidgets } from "@/core/stores/desktop-store";
import { useAppTheme } from "@/hooks/use-app-theme";

telecomWidgetHost.bind({
  useWidgets: () => useWidgets(),
  usePinActions: () => {
    const pinWidget = useDashboardHistoryStore((s) => s.doPinWidget);
    const removeWidget = useDashboardHistoryStore((s) => s.doRemoveWidget);
    const pinFormulatorWidget = useDashboardHistoryStore((s) => s.doPinFormulatorWidget);
    const unpinFormulatorWidget = useDashboardHistoryStore((s) => s.doUnpinFormulatorWidget);
    return {
      pinWidget: (type, config, x, y, label) =>
        pinWidget(type as DesktopWidget["type"], config, x, y, label),
      removeWidget: (id, type, config, x, y, label) =>
        removeWidget(id, type as DesktopWidget["type"], config, x, y, label),
      pinFormulatorWidget,
      unpinFormulatorWidget,
    };
  },
});

telecomThemeHost.bind({ useResolvedTheme: () => useAppTheme().resolvedTheme });

telecomAiHost.bind({ useGenerateStructured: () => useAI().generateStructured });
