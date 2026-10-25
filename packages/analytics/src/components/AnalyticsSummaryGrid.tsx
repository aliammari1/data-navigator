import { cn } from "@dn/ui";
import * as React from "react";
import { KpiMetricCard, type KpiMetricCardProps } from "./KpiMetricCard.js";

export interface AnalyticsSummaryGridProps {
  metrics: KpiMetricCardProps[];
  className?: string;
}

export function AnalyticsSummaryGrid({ metrics, className }: AnalyticsSummaryGridProps) {
  return (
    <div
      data-testid="analytics-summary-grid"
      className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4", className)}
    >
      {metrics.map((metric, idx) => (
        <KpiMetricCard key={idx} {...metric} />
      ))}
    </div>
  );
}
