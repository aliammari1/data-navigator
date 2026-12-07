/** Offline settings backup with the app's storage and browser adapters. */
import {
  createSettingsBackupService,
  downloadSettingsBackupBlob,
  type RestoreResult,
  restoreSettingsFromText,
  type SettingsBackupFile,
} from "@dn/settings";
import { STORAGE_KEYS } from "@dn/storage";
import { exportAppSettingsRemote, putAppSettingRemote } from "@/adapters/settings/settings-client";
import { discardLocalWorkingCopy } from "@/adapters/storage/drizzle-storage";
import { useSettingsStore } from "@/core/stores/settings-store";

export type { RestoreResult, SettingsBackupFile } from "@dn/settings";

const backup = createSettingsBackupService({
  namespace: "settings",
  persistKey: STORAGE_KEYS.settings,
  exportSettings: exportAppSettingsRemote,
  writeSetting: async (namespace, key, value) => {
    // The synchronous localStorage copy would otherwise shadow the restored row
    // when the store rehydrates, making the restore a no-op.
    discardLocalWorkingCopy(key);
    return putAppSettingRemote(namespace, key, value);
  },
  currentState: () => useSettingsStore.getState(),
  rehydrate: () => useSettingsStore.persist.rehydrate(),
});

export function buildSettingsBackup(): Promise<SettingsBackupFile> {
  return backup.build();
}

/** Trigger a browser download of the current settings as JSON. */
export async function downloadSettingsBackup(): Promise<void> {
  const data = await buildSettingsBackup();
  downloadSettingsBackupBlob(data);
}

export async function restoreSettingsFromFile(file: File): Promise<RestoreResult> {
  return restoreSettingsFromText(backup, await file.text());
}
