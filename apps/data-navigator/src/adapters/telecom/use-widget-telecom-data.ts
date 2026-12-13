import { useWidgetTelecomData as useTelecomWidgetData } from "@dn/telecom/ui/widgets/use-widget-telecom-data";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { useTelecomStore } from "@/adapters/telecom/session-store";
import { useTelecomSessionStore } from "@/core/stores/app-session-store";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";

export function useWidgetTelecomData() {
  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const widgetDate = useDesktopStore((s) => s.widgetDate);
  const needsDaily = useDesktopStore((s) => s.widgets.some((w) => w.type === "daily-trend"));
  const storedMapping = useTelecomStore((s) => s.columnMapping);
  const storedStatusMapping = useTelecomStore((s) => s.statusMapping);
  const storedFileName = useTelecomStore((s) => s.fileName);
  const reportTableName = useTelecomSessionStore((s) => s.tableName);
  return useTelecomWidgetData({
    datasets,
    activeDatasetId,
    widgetDate,
    needsDaily,
    storedMapping,
    storedStatusMapping,
    storedFileName,
    reportTableName,
    runReadOnlyQuery,
  });
}
