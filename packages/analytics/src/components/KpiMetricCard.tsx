import { cn } from "@dn/ui";
import * as React from "react";

export interface KpiMetricCardProps {
  title: string;
  value: string | number;
  changePercent?: number;
  description?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function KpiMetricCard({
  title,
  value,
  changePercent,
  description,
  prefix,
  suffix,
  className,
}: KpiMetricCardProps) {
  const isPositive = changePercent != null && changePercent > 0;
  const isNegative = changePercent != null && changePercent < 0;

  return (
    <div
      data-testid="kpi-metric-card"
      className={cn(
        "p-4 rounded-lg border border-border bg-card text-card-foreground shadow-xs flex flex-col justify-between",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        {changePercent != null && (
          <span
            data-testid="kpi-change-badge"
            className={cn(
              "text-[10px] font-semibold px-1.5 py-0.5 rounded-full",
              isPositive
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : isNegative
                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {isPositive ? "+" : ""}
            {changePercent.toFixed(1)}%
          </span>
        )}
      </div>

      <div className="mt-2 flex items-baseline gap-1">
        {prefix && <span className="text-sm font-semibold text-muted-foreground">{prefix}</span>}
        <span className="text-2xl font-bold tracking-tight">{value}</span>
        {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
      </div>

      {description && <p className="mt-1 text-xs text-muted-foreground truncate">{description}</p>}
    </div>
  );
}
