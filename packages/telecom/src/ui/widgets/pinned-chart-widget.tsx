"use client";

import { buildOption } from "@dn/visualization";
import { EChart, useWidgetRegistry } from "@dn/visualization/ui";
import { useMemo } from "react";

interface PinnedChartWidgetProps {
  config: Record<string, unknown>;
}

/** Render the saved chart snapshot instead of a shortcut to an unrelated screen. */
export function PinnedChartWidget({ config }: PinnedChartWidgetProps) {
  const widget = useWidgetRegistry((state) =>
    state.widgets.find((item) => item.id === config.formulatorWidgetId),
  );
  const option = useMemo(
    () => (widget?.result ? buildOption(widget.chartSpec, widget.result.data) : null),
    [widget],
  );
  const title = widget?.title ?? String(config.title || "Graphique Épinglé");
  return (
    <div className="flex h-full min-w-0 flex-col gap-1 p-1">
      <p
        className="truncate text-xs font-medium"
        style={{ color: "var(--glass-text)" }}
        title={title}
      >
        {title}
      </p>
      {option ? (
        <EChart option={option} height={140} />
      ) : (
        <p className="text-xs text-muted-foreground">
          Ce graphique enregistré n’est plus disponible.
        </p>
      )}
    </div>
  );
}
