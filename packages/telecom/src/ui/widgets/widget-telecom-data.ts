import type * as Types from "../../domain/types";

export interface WidgetTelecomData {
  /** Whether a telecom dataset is loaded and its KPIs are available. */
  ready: boolean;
  /** State of the active report, including the optional date filter. */
  status: "loading" | "error" | "empty" | "ready";
  /** Short user-facing explanation when status is not ready. */
  message: string;
  /** Whole-dataset trend has its own loading state; the selected day does not filter it. */
  dailyStatus: "loading" | "error" | "empty" | "ready";
  dailyMessage: string;
  /** Name of the active telecom report (for labels). Empty when none. */
  fileName: string;
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  /** Per-day trend across the whole dataset (date filter does not apply). */
  daily: Types.DailyTrendRow[];
  widgetDate: string | null;
}
