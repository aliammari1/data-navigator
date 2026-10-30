/** Offline settings backup with the app's storage and browser adapters. */
import {
  createSettingsBackupService,
  type RestoreResult,
  type SettingsBackupFile,
} from "@dn/settings";
import { useSettingsStore } from "@/core/stores/settings-store";
import { exportAppSettingsRemote, putAppSettingRemote } from "@/platform/settings/settings-client";
import { STORAGE_KEYS } from "@/platform/storage/storage-keys";

export type { RestoreResult, SettingsBackupFile } from "@dn/settings";

const backup = createSettingsBackupService({
  namespace: "settings",
  persistKey: STORAGE_KEYS.settings,
  exportSettings: exportAppSettingsRemote,
  writeSetting: putAppSettingRemote,
  currentState: () => useSettingsStore.getState(),
  rehydrate: () => useSettingsStore.persist.rehydrate(),
});

export function buildSettingsBackup(): Promise<SettingsBackupFile> {
  return backup.build();
}

/** Trigger a browser download of the current settings as JSON. */
export async function downloadSettingsBackup(): Promise<void> {
  const data = await buildSettingsBackup();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const stamp = new Date().toISOString().slice(0, 10);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `data-navigator-settings-${stamp}.json`;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function restoreSettingsFromFile(file: File): Promise<RestoreResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  return backup.restore(raw);
}
