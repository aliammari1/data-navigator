/** Host adapter for settings-gated notifications used across production features. */
import { createSettingsNotifier, type NotificationKind } from "@dn/settings";
import { toast } from "sonner";
import { useSettingsStore } from "@/core/stores/settings-store";

export type { NotificationCategory, NotifyOptions } from "@dn/settings";

const notifier = createSettingsNotifier({
  isEnabled: (category) => useSettingsStore.getState().notifications[category] === true,
  show: (kind: NotificationKind, message: string, description?: string) => {
    const payload = description ? { description } : undefined;
    switch (kind) {
      case "success":
        toast.success(message, payload);
        break;
      case "error":
        toast.error(message, payload);
        break;
      case "warning":
        toast.warning(message, payload);
        break;
      default:
        toast.info(message, payload);
    }
  },
});

export const isNotificationEnabled = notifier.isNotificationEnabled;
export const notify = notifier.notify;
export const notifyUpload = notifier.notifyUpload;
export const notifyQuery = notifier.notifyQuery;
export const notifyError = notifier.notifyError;
export const notifyCollaboration = notifier.notifyCollaboration;
