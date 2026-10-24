import { buildTelecomAlerts, type TelecomAlert } from "@/features/telecom/lib/insights";
import type { CanalSummary, KPISummary } from "@/features/telecom/types";

export type PresentedAlertLevel = TelecomAlert["level"];

export interface PresentedTelecomAlert {
  level: PresentedAlertLevel;
  msg: string;
  variant: "destructive" | "default";
  className: string;
  icon: "critical" | "warning" | "info";
}

const LEVEL_CLASS: Record<PresentedAlertLevel, string> = {
  critical: "",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400",
  info: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 [&>svg]:text-blue-600 dark:[&>svg]:text-blue-400",
};

export function presentTelecomAlerts(
  kpi: KPISummary,
  canals: CanalSummary[],
): PresentedTelecomAlert[] {
  return buildTelecomAlerts(kpi, canals).map((alert) => ({
    ...alert,
    variant: alert.level === "critical" ? "destructive" : "default",
    className: LEVEL_CLASS[alert.level],
    icon: alert.level === "critical" ? "critical" : alert.level === "warning" ? "warning" : "info",
  }));
}
