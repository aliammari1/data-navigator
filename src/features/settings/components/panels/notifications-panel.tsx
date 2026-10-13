"use client";

import { Bell, Monitor } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/shallow";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/core/stores/settings-store";
import {
  type NotificationPermissionState,
  notificationPermission,
  requestNotificationPermission,
} from "@/platform/notifications/permission";
import { useRuntimeMode } from "@/platform/runtime-mode";
import { notify } from "../../lib/notifications";
import { Section, SettingRow, Toggle } from "../controls";

function DesktopNotificationsSection() {
  const [permission, setPermission] = useState<NotificationPermissionState>("default");
  const permissionLabel =
    permission === "granted"
      ? "On"
      : permission === "denied"
        ? "Blocked in system settings"
        : permission === "unsupported"
          ? "Unavailable on this device"
          : "Not enabled";

  useEffect(() => {
    setPermission(notificationPermission());
  }, []);

  return (
    <Section title="Desktop Notifications" icon={Monitor}>
      <SettingRow
        label="Desktop alerts"
        description={`Status: ${permissionLabel}. Alerts from Channel Monitor and Telecom Report can appear while this window is in the background.`}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={
            permission === "granted" || permission === "denied" || permission === "unsupported"
          }
          onClick={async () => setPermission(await requestNotificationPermission())}
        >
          {permission === "granted"
            ? "Enabled"
            : permission === "denied"
              ? "Blocked"
              : permission === "unsupported"
                ? "Unavailable"
                : "Enable alerts"}
        </Button>
      </SettingRow>
    </Section>
  );
}

export function NotificationsPanel() {
  const online = useRuntimeMode((s) => s.mode === "online");
  const { uploads, queries, errors, collaboration, digest } = useSettingsStore(
    useShallow((s) => ({
      uploads: s.notifications.uploads,
      queries: s.notifications.queries,
      errors: s.notifications.errors,
      collaboration: s.notifications.collaboration,
      digest: s.notifications.digest,
    })),
  );
  const setNotifications = useSettingsStore((s) => s.setNotifications);

  return (
    <>
      <DesktopNotificationsSection />
      <Section title="Notification Preferences" icon={Bell}>
        <Toggle
          checked={uploads}
          onChange={(v) => setNotifications({ uploads: v })}
          label="File uploads"
          description="Notify when a file finishes uploading or fails"
        />
        <Toggle
          checked={queries}
          onChange={(v) => setNotifications({ queries: v })}
          label="Long-running queries"
          description="Alert when a query takes more than 5 seconds"
        />
        <Toggle
          checked={errors}
          onChange={(v) => setNotifications({ errors: v })}
          label="Errors & warnings"
          description="DuckDB errors, parse failures, data quality issues"
        />
        {online && (
          <Toggle
            checked={collaboration}
            onChange={(v) => setNotifications({ collaboration: v })}
            label="Collaboration"
            description="Comments, mentions, and team activity (LAN-only)"
          />
        )}
        <Toggle
          checked={digest}
          onChange={(v) => setNotifications({ digest: v })}
          label="Daily digest"
          description="Summary of activity (stored locally, fully offline)"
        />
      </Section>

      <Section title="Try a notification" icon={Bell}>
        <SettingRow
          label="Send a sample alert"
          description="Samples use your preferences above. Turn on a category to preview its alert."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const shown = notify("uploads", "Upload complete", {
                  kind: "success",
                  description: "sample.csv · 12,304 rows",
                });
                if (!shown)
                  toast.info("Upload notifications are off", {
                    description: "Enable 'File uploads' above to see them.",
                  });
              }}
            >
              Preview file upload
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const shown = notify("queries", "Query finished", {
                  description: "SELECT … took 6.2s",
                });
                if (!shown)
                  toast.info("Query notifications are off", {
                    description: "Enable 'Long-running queries' above.",
                  });
              }}
            >
              Preview long query
            </Button>
          </div>
        </SettingRow>
      </Section>
    </>
  );
}
