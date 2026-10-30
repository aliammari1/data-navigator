export type NotificationCategory = "uploads" | "queries" | "errors" | "collaboration" | "digest";
export type NotificationKind = "success" | "error" | "info" | "warning";

export interface NotifyOptions {
  description?: string;
  force?: boolean;
  kind?: NotificationKind;
}

export interface NotificationAdapter {
  isEnabled(category: NotificationCategory): boolean;
  show(kind: NotificationKind, message: string, description?: string): void;
}

/** Decide when to surface an event; the host owns live settings and presentation. */
export function createSettingsNotifier(adapter: NotificationAdapter) {
  const isNotificationEnabled = (category: NotificationCategory) => adapter.isEnabled(category);
  const notify = (
    category: NotificationCategory,
    message: string,
    options: NotifyOptions = {},
  ): boolean => {
    const { description, force = false, kind = "info" } = options;
    if (!force && !isNotificationEnabled(category)) return false;
    adapter.show(kind, message, description);
    return true;
  };

  return {
    isNotificationEnabled,
    notify,
    notifyUpload: (message: string, options?: NotifyOptions) => notify("uploads", message, options),
    notifyQuery: (message: string, options?: NotifyOptions) => notify("queries", message, options),
    notifyError: (message: string, options?: NotifyOptions) =>
      notify("errors", message, { kind: "error", force: true, ...options }),
    notifyCollaboration: (message: string, options?: NotifyOptions) =>
      notify("collaboration", message, options),
  };
}
