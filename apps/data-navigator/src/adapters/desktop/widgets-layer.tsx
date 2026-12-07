import { WidgetsLayer as DesktopWidgetsLayer } from "@dn/desktop/widgets-layer";
import {
  renderWidgetBody,
  widgetConfigChoices,
  widgetRemovalLabel,
  widgetSize,
} from "@dn/telecom/ui/widgets/widget-registry";
import { useWidgetTelecomData } from "@/adapters/telecom/use-widget-telecom-data";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { type DesktopWidget, useDesktopActions, useWidgets } from "@/core/stores/desktop-store";

function BoundWidgetsLayer({ widgets }: { widgets: DesktopWidget[] }) {
  const data = useWidgetTelecomData();
  const { moveWidget, updateWidgetConfig } = useDesktopActions();
  const doRemoveWidget = useDashboardHistoryStore((state) => state.doRemoveWidget);
  return (
    <DesktopWidgetsLayer<DesktopWidget>
      widgets={widgets}
      sizeOf={widgetSize}
      renderBody={(widget) => renderWidgetBody(widget, data)}
      configChoices={widgetConfigChoices}
      onMove={moveWidget}
      onConfigure={updateWidgetConfig}
      onRemove={(widget) =>
        doRemoveWidget(
          widget.id,
          widget.type,
          widget.config,
          widget.x,
          widget.y,
          widgetRemovalLabel(widget),
        )
      }
    />
  );
}

/** Desktop widget layer bound to the desktop store, dashboard history and live telecom data; the heavy data hook mounts only when widgets exist. */
export function WidgetsLayer() {
  const widgets = useWidgets();
  if (widgets.length === 0) {
    return null;
  }
  return <BoundWidgetsLayer widgets={widgets} />;
}
