"use client";

import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { memo } from "react";
import { useOverviewFlowCanalSelection } from "@/features/telecom/hooks/use-telecom-time-ui";
import type * as Types from "@/features/telecom/types";
import { OverviewFlowCanvas } from "./overview-flow-canvas";

export const OverviewFlow = memo(function OverviewFlow({
  canals,
  kpi,
  hourly,
  leafStats,
}: {
  canals: Types.CanalSummary[];
  kpi: Types.KPISummary | null;
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  m: Types.ColumnMapping;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const { selectedCanalId, setSelectedCanalId } = useOverviewFlowCanalSelection();

  return (
    <div className="space-y-4">
      <ReactFlowProvider>
        <OverviewFlowCanvas
          canals={canals}
          kpi={kpi}
          hourly={hourly}
          selectedCanalId={selectedCanalId}
          onSelectCanal={setSelectedCanalId}
          leafStats={leafStats}
        />
      </ReactFlowProvider>
    </div>
  );
});
