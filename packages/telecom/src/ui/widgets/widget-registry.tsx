"use client";

import { AmountWidget } from "./amount-widget";
import { ChannelsWidget } from "./channels-widget";
import { ClockWidget } from "./clock-widget";
import { CustomersWidget } from "./customers-widget";
import { DailyTrendWidget } from "./daily-trend-widget";
import { HourlyBarWidget } from "./hourly-bar-widget";
import { KPI_METRICS, KpiWidget } from "./kpi-widget";
import { MiniReportWidget } from "./mini-report-widget";
import { PinnedChartWidget } from "./pinned-chart-widget";
import { RevenueGroupWidget } from "./revenue-group-widget";
import { SparklineWidget } from "./sparkline-widget";
import { StatusDonutWidget } from "./status-donut-widget";
import { SuccessRateWidget } from "./success-rate-widget";
import type { WidgetTelecomData } from "./widget-telecom-data";

/** Minimal widget shape the registry renders; the host desktop store's `DesktopWidget` satisfies it. */
export interface RegistryWidget {
  type: TelecomWidgetType;
  config: Record<string, unknown>;
}

export type TelecomWidgetType =
  | "kpi"
  | "sparkline"
  | "clock"
  | "channels"
  | "amount"
  | "customers"
  | "status-donut"
  | "hourly-bar"
  | "mini-report"
  | "pinned-chart"
  | "revenue-group"
  | "success-rate"
  | "daily-trend";

/**
 * Widget registry — single source of truth mapping a `DesktopWidget.type` to its
 * renderer, default card size, and whether it needs live telecom analytics.
 *
 * `renderWidgetBody` returns the inner body for a widget (no chrome); the
 * `WidgetsLayer` wraps it in the draggable glass card. Telecom-backed widgets
 * receive the shared `WidgetTelecomData`; the clock ignores it.
 */
export interface WidgetSize {
  w: number;
  h: number;
}

interface WidgetDefinition {
  /** Default card footprint in px (used when laying out new widgets). */
  size: WidgetSize;
  /** Whether this widget reads from the live telecom analytics pipeline. */
  needsData: boolean;
  /** Human label (French) for menus / accessibility. */
  label: string;
}

const WIDGET_DEFINITIONS: Record<TelecomWidgetType, WidgetDefinition> = {
  kpi: { size: { w: 180, h: 116 }, needsData: true, label: "Indicateur" },
  sparkline: { size: { w: 220, h: 116 }, needsData: true, label: "Courbe horaire" },
  channels: { size: { w: 220, h: 168 }, needsData: true, label: "Canaux" },
  clock: { size: { w: 180, h: 116 }, needsData: false, label: "Horloge" },
  amount: { size: { w: 180, h: 116 }, needsData: true, label: "Montant" },
  customers: { size: { w: 180, h: 116 }, needsData: true, label: "Abonnés" },
  "status-donut": { size: { w: 220, h: 140 }, needsData: true, label: "Statuts" },
  "hourly-bar": { size: { w: 260, h: 116 }, needsData: true, label: "Volume / heure" },
  "mini-report": { size: { w: 200, h: 180 }, needsData: true, label: "Mini rapport" },
  "pinned-chart": { size: { w: 300, h: 200 }, needsData: false, label: "Graphique épinglé" },
  "revenue-group": { size: { w: 220, h: 168 }, needsData: true, label: "Revenu / groupe" },
  "success-rate": { size: { w: 220, h: 168 }, needsData: true, label: "Taux par groupe" },
  "daily-trend": { size: { w: 260, h: 116 }, needsData: true, label: "Tendance journalière" },
};

/** Default footprint for a widget type (fallback 180×116 for unknown types). */
export function widgetSize(type: TelecomWidgetType): WidgetSize {
  return WIDGET_DEFINITIONS[type]?.size ?? { w: 180, h: 116 };
}

/**
 * Render a widget's inner body for the given type.
 * Returns `null` for an unknown type so the layer can skip it gracefully.
 */
export function renderWidgetBody(widget: RegistryWidget, data: WidgetTelecomData): React.ReactNode {
  if (
    WIDGET_DEFINITIONS[widget.type]?.needsData &&
    widget.type !== "daily-trend" &&
    data.status !== "ready"
  ) {
    return (
      <div
        className="flex h-full items-center justify-center p-2 text-center text-[11px]"
        style={{ color: "var(--glass-text-dim)" }}
      >
        {data.message}
      </div>
    );
  }
  switch (widget.type) {
    case "kpi":
      return <KpiWidget data={data} config={widget.config} />;
    case "sparkline":
      return <SparklineWidget data={data} config={widget.config} />;
    case "channels":
      return <ChannelsWidget data={data} config={widget.config} />;
    case "clock":
      return <ClockWidget config={widget.config} />;
    case "amount":
      return <AmountWidget data={data} config={widget.config} />;
    case "customers":
      return <CustomersWidget data={data} config={widget.config} />;
    case "status-donut":
      return <StatusDonutWidget data={data} config={widget.config} />;
    case "hourly-bar":
      return <HourlyBarWidget data={data} config={widget.config} />;
    case "mini-report":
      return <MiniReportWidget data={data} config={widget.config} />;
    case "pinned-chart":
      return <PinnedChartWidget config={widget.config} />;
    case "revenue-group":
      return <RevenueGroupWidget data={data} config={widget.config} />;
    case "success-rate":
      return <SuccessRateWidget data={data} config={widget.config} />;
    case "daily-trend":
      return <DailyTrendWidget data={data} config={widget.config} />;
    default:
      return null;
  }
}

/** Label recorded in the dashboard history when a widget is removed. */
export function widgetRemovalLabel(widget: RegistryWidget): string {
  if (widget.type === "kpi") {
    return `Indicateur (${String(widget.config.metric ?? "")})`;
  }
  if (widget.type === "pinned-chart") {
    return String(widget.config.title ?? "Graphique");
  }
  return widget.type;
}

/** Right-click configuration choices for a widget (KPI metric picker); empty for other types. */
export function widgetConfigChoices(
  widget: RegistryWidget,
): { label: string; config: Record<string, unknown> }[] {
  if (widget.type !== "kpi") {
    return [];
  }
  return KPI_METRICS.map((metric) => ({
    label: metric.label,
    config: { ...widget.config, metric: metric.id },
  }));
}
