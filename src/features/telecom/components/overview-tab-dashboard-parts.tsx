"use client";

import { Pin } from "lucide-react";
import { useDashboardHistoryStore } from "@/core/stores/dashboard-history-store";
import { type DesktopWidget, useWidgets } from "@/features/desktop/store/desktop-store";
import { cn } from "@/shared/utils";
import { KPICard, type KPICardProps } from "./kpi-card";

function usePinToDesktop(opts: {
  type: DesktopWidget["type"];
  config: Record<string, unknown>;
  match: (w: DesktopWidget) => boolean;
  label: string;
}) {
  const widgets = useWidgets();
  const doPinWidget = useDashboardHistoryStore((s) => s.doPinWidget);
  const doRemoveWidget = useDashboardHistoryStore((s) => s.doRemoveWidget);
  const existing = widgets.find(opts.match);

  return {
    pinned: Boolean(existing),
    toggle: () => {
      if (existing) {
        doRemoveWidget(
          existing.id,
          existing.type,
          existing.config,
          existing.x,
          existing.y,
          opts.label,
        );
      } else {
        const offset = 20 + widgets.length * 16;
        doPinWidget(opts.type, opts.config, offset, offset, opts.label);
      }
    },
  };
}

function useKpiPin(metric: string, label: string) {
  return usePinToDesktop({
    type: "kpi",
    config: { metric },
    match: (w) => w.type === "kpi" && w.config.metric === metric,
    label: `Indicateur (${label})`,
  });
}

function useChartPin(type: DesktopWidget["type"], label: string) {
  return usePinToDesktop({
    type,
    config: {},
    match: (w) => w.type === type,
    label,
  });
}

export function ChartPinButton({ type, label }: { type: DesktopWidget["type"]; label: string }) {
  const { pinned, toggle } = useChartPin(type, label);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        toggle();
      }}
      title={pinned ? "Retirer du bureau" : "Épingler au bureau"}
      aria-label={pinned ? "Retirer du bureau" : "Épingler au bureau"}
      aria-pressed={pinned}
      className={cn(
        "grid size-7 place-items-center rounded-lg border transition-colors",
        pinned
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-primary",
      )}
    >
      <Pin className={cn("size-3.5", pinned && "fill-current")} />
    </button>
  );
}

const KpiCardBase = KPICard;

export function PinnableKpiCard(props: KPICardProps) {
  const metric = props.kpiKey ? String(props.kpiKey) : "";
  const label = typeof props.label === "string" ? props.label : metric;
  const { pinned, toggle } = useKpiPin(metric, label);
  if (!metric) return <KpiCardBase {...props} />;
  return <KpiCardBase {...props} pinned={pinned} onPin={toggle} />;
}

export function ExportToggle({
  checked,
  onToggle,
  label = "Exporter",
  ariaLabel,
}: {
  checked: boolean;
  onToggle: () => void;
  label?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel ?? (label || "Exporter")}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors",
        checked
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted",
      )}
      aria-pressed={checked}
    >
      <span
        className={cn(
          "flex h-3.5 w-3.5 items-center justify-center rounded border",
          checked ? "border-primary bg-primary" : "border-border",
        )}
      >
        {checked && (
          <svg
            aria-hidden="true"
            viewBox="0 0 10 10"
            className="h-2.5 w-2.5 text-white"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <polyline points="1.5,5 4,7.5 8.5,2.5" />
          </svg>
        )}
      </span>
      {label}
    </button>
  );
}
