import { TabCollabTrigger } from "@dn/collaboration/ui";
import {
  type NotificationItem,
  DatasetPicker as PackageDatasetPicker,
  NotificationsBell as PackageNotificationsBell,
  type ShellNavHost,
} from "@dn/desktop/ui";
import { useNavigate } from "@tanstack/react-router";
import { Database, GitBranch, Table2, Upload, Users, Zap } from "lucide-react";
import { useMemo } from "react";
import { HrefLink } from "@/adapters/routing/host-navigation";
import { useFeatureAvailability } from "@/composition/host-features";
import { type ActivityType, useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useDataStore } from "@/core/stores/data-store";
import { useNotificationSettings } from "@/core/stores/settings-store";

/**
 * App binding of the `@dn/desktop` sidebar navigation port: router link, the collaboration
 * tab trigger and plugin-aware collaboration availability.
 */
export const shellNavHost: ShellNavHost = {
  Link: HrefLink,
  CollabTrigger: TabCollabTrigger,
  useCollabAvailable: () => useFeatureAvailability("collaboration"),
};

type NotificationCategory = "uploads" | "queries" | "collaboration" | "errors";

const ACTIVITY_PRESENTATION: Record<
  ActivityType,
  { category: NotificationCategory; icon: NotificationItem["icon"]; toneClassName: string }
> = {
  dataset_uploaded: { category: "uploads", icon: Upload, toneClassName: "text-emerald-400" },
  dataset_selected: { category: "uploads", icon: Table2, toneClassName: "text-blue-400" },
  telecom_opened: { category: "uploads", icon: Database, toneClassName: "text-cyan-400" },
  telecom_analysis_saved: {
    category: "collaboration",
    icon: Users,
    toneClassName: "text-violet-400",
  },
  transform_run: { category: "queries", icon: GitBranch, toneClassName: "text-amber-400" },
  query_run: { category: "queries", icon: Zap, toneClassName: "text-blue-400" },
};

/**
 * Activity bell fed by the durable activity store, filtered by the user's notification
 * settings (category/icon policy is product-owned).
 */
export function NotificationsBell() {
  const events = useActivityStore((s) => s.events);
  const clearEvents = useActivityStore((s) => s.clearEvents);
  const settings = useNotificationSettings();
  const items = useMemo<NotificationItem[]>(
    () =>
      events
        .filter(
          (event) => settings[ACTIVITY_PRESENTATION[event.type]?.category ?? "uploads"] ?? true,
        )
        .slice(0, 20)
        .map((event) => {
          const presentation = ACTIVITY_PRESENTATION[event.type];
          return {
            id: event.id,
            message: event.message,
            createdAt: event.createdAt,
            icon: presentation?.icon ?? Database,
            toneClassName: presentation?.toneClassName ?? "text-muted-foreground",
          };
        }),
    [events, settings],
  );
  return <PackageNotificationsBell items={items} onClear={clearEvents} />;
}

/** Dataset picker bound to the data store; selecting also updates app context and activity. */
export function DatasetPicker() {
  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);
  const loadedTableNames = useDataStore((s) => s.loadedTableNames);
  const setAppContext = useAppContextStore((s) => s.setContext);
  const addActivity = useActivityStore((s) => s.addEvent);
  const navigate = useNavigate();

  const onSelect = (datasetId: string) => {
    const ds = datasets.find((d) => d.id === datasetId);
    if (!ds) {
      return;
    }
    setActiveDataset(ds.id);
    setAppContext({
      activeDomain: "general",
      activeDatasetId: ds.id,
      activeTableName: ds.tableName,
    });
    addActivity({
      type: "dataset_selected",
      message: `Selected dataset ${ds.name}`,
      datasetId: ds.id,
      tableName: ds.tableName,
    });
  };

  return (
    <PackageDatasetPicker
      datasets={datasets}
      activeDatasetId={activeDatasetId}
      loadedTableNames={loadedTableNames}
      onSelect={onSelect}
      onUpload={() => void navigate({ to: "/dashboard/upload" })}
    />
  );
}
