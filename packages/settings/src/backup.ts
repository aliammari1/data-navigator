import { SettingsBackupSchema, SettingsExportEnvelopeSchema } from "./schema.js";

export interface SettingsBackupFile {
  kind: "data-navigator-settings-backup";
  version: number;
  exportedAt: string;
  settings: Record<string, unknown>;
}

export type RestoreResult = { ok: true; restoredKeys: number } | { ok: false; error: string };

const BLOCKED_SETTING_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function blockedSettingKeyInRaw(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const settings = (raw as { settings?: unknown }).settings;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return null;
  for (const key of Object.keys(settings)) {
    if (BLOCKED_SETTING_KEYS.has(key)) return key;
  }
  return null;
}

/** Host-specific storage, current state, and rehydration remain outside this package. */
export interface SettingsBackupAdapter {
  namespace: string;
  persistKey: string;
  exportSettings(namespace: string): Promise<Record<string, Record<string, unknown>>>;
  writeSetting(namespace: string, key: string, value: unknown): Promise<unknown>;
  currentState(): unknown;
  rehydrate(): Promise<void> | void;
}

export function createSettingsBackupService(adapter: SettingsBackupAdapter) {
  return {
    async build(): Promise<SettingsBackupFile> {
      let settings: Record<string, unknown> = {};
      try {
        const exported = await adapter.exportSettings(adapter.namespace);
        const parsed = SettingsExportEnvelopeSchema.safeParse(exported);
        if (parsed.success && parsed.data.settings) {
          settings = parsed.data.settings;
        } else if (exported[adapter.namespace]) {
          settings = exported[adapter.namespace];
        }
      } catch {
        settings = {};
      }

      if (Object.keys(settings).length === 0) {
        settings = { [adapter.persistKey]: { state: adapter.currentState(), version: 0 } };
      }

      return {
        kind: "data-navigator-settings-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
      };
    },

    async restore(raw: unknown): Promise<RestoreResult> {
      const blockedKey = blockedSettingKeyInRaw(raw);
      if (blockedKey) {
        return { ok: false, error: `Invalid setting key "${blockedKey}".` };
      }

      const fileShape = SettingsExportEnvelopeSchema.safeParse(raw);
      if (!fileShape.success || !fileShape.data.settings) {
        return { ok: false, error: "Not a recognised settings backup." };
      }

      let restoredKeys = 0;
      for (const [key, value] of Object.entries(fileShape.data.settings)) {
        if (BLOCKED_SETTING_KEYS.has(key)) {
          return { ok: false, error: `Invalid setting key "${key}".` };
        }
        if (key === adapter.persistKey) {
          const blob = value as { state?: unknown; version?: unknown };
          if (!SettingsBackupSchema.safeParse(blob?.state ?? {}).success) {
            return { ok: false, error: "Settings payload failed validation." };
          }
        }
        try {
          await adapter.writeSetting(adapter.namespace, key, value);
          restoredKeys += 1;
        } catch {
          return { ok: false, error: `Failed to write setting "${key}".` };
        }
      }

      if (restoredKeys === 0) return { ok: false, error: "Backup contained no settings." };

      try {
        await adapter.rehydrate();
      } catch {
        // Durable rows were already written; a reload can pick them up.
      }
      return { ok: true, restoredKeys };
    },
  };
}
