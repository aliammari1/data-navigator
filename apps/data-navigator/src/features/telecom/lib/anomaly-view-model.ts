import type { RowAnomaly } from "./period-queries";
import { successRateTextClass } from "./status-presentation";

export function presentAnomalies(rows: RowAnomaly[]) {
  return rows.map((row) => ({
    ...row,
    key: `${row.canal}-${row.hour}`,
    hourLabel: `${String(row.hour).padStart(2, "0")}h`,
    severityClass:
      row.z >= 4
        ? "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
        : row.z >= 3
          ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
          : "border-yellow-300 bg-yellow-50 text-yellow-700 dark:border-yellow-500/40 dark:bg-yellow-500/10 dark:text-yellow-300",
    successClass: `${successRateTextClass(row.successRate)} text-[10px]`,
  }));
}
