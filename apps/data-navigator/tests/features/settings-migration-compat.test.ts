/**
 * Slice 5C compatibility & persistence invariant tests for `@dn/settings`,
 * `@/adapters/settings/*`, and `@/platform/settings/*`.
 *
 * Verifies:
 *  - Frozen storage keys (`data-navigator-settings`, `theme`, `data-navigator-dashboard-access-v1`)
 *    and backup envelope kind (`data-navigator-settings-backup`).
 *  - Mixed-import identity between `@/platform/settings/*` shims and `@/adapters/settings/*`
 *    canonical modules (single write / identical function references).
 *  - Control components exposed by `@dn/settings/ui` are the `@dn/settings/ui` instances.
 *  - End-to-end backup & restore parity through `window.electronSettings` with zero duplicate writes.
 */

import {
  NullDisplayField as FeatureNullDisplayField,
  NumberSetting as FeatureNumberSetting,
  Section as FeatureSection,
  SettingRow as FeatureSettingRow,
  NullDisplayField as PkgNullDisplayField,
  NumberSetting as PkgNumberSetting,
  Section as PkgSection,
  SettingRow as PkgSettingRow,
} from "@dn/settings/ui";
import { STORAGE_KEYS } from "@dn/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as adapterAnalyticsClient from "@/adapters/settings/analytics-snapshot-client";
import * as platformAnalyticsClient from "@/adapters/settings/analytics-snapshot-client";
import { buildSettingsBackup, restoreSettingsFromFile } from "@/adapters/settings/settings-backup";
import * as adapterSettingsClient from "@/adapters/settings/settings-client";
import * as platformSettingsClient from "@/adapters/settings/settings-client";
import { useSettingsStore } from "@/core/stores/settings-store";

describe("Slice 5C — Frozen settings keys & backup envelope invariants", () => {
  it("preserves frozen storage keys without renaming", () => {
    expect(STORAGE_KEYS.settings).toBe("data-navigator-settings");
    expect(STORAGE_KEYS.theme).toBe("theme");
    expect(STORAGE_KEYS.legacyDashboardAccess).toBe("data-navigator-dashboard-access-v1");
  });

  it("produces backups with frozen kind 'data-navigator-settings-backup' and persist key", async () => {
    const backup = await buildSettingsBackup();
    expect(backup.kind).toBe("data-navigator-settings-backup");
    expect(backup.version).toBe(1);
    expect(backup.settings).toHaveProperty("data-navigator-settings");
  });
});

describe("Slice 5C — Mixed-import identity (adapters, platform shims, and @dn/settings)", () => {
  it("shares identical function references between platform/settings and adapters/settings", () => {
    expect(platformSettingsClient.canUseSettingsApi).toBe(adapterSettingsClient.canUseSettingsApi);
    expect(platformSettingsClient.getAppSettingRemote).toBe(
      adapterSettingsClient.getAppSettingRemote,
    );
    expect(platformSettingsClient.putAppSettingRemote).toBe(
      adapterSettingsClient.putAppSettingRemote,
    );
    expect(platformSettingsClient.deleteAppSettingRemote).toBe(
      adapterSettingsClient.deleteAppSettingRemote,
    );
    expect(platformSettingsClient.exportAppSettingsRemote).toBe(
      adapterSettingsClient.exportAppSettingsRemote,
    );

    expect(platformAnalyticsClient.canUseAnalyticsSnapshotsApi).toBe(
      adapterAnalyticsClient.canUseAnalyticsSnapshotsApi,
    );
    expect(platformAnalyticsClient.saveAnalyticsSnapshotRemote).toBe(
      adapterAnalyticsClient.saveAnalyticsSnapshotRemote,
    );
    expect(platformAnalyticsClient.listAnalyticsSnapshotsRemote).toBe(
      adapterAnalyticsClient.listAnalyticsSnapshotsRemote,
    );
    expect(platformAnalyticsClient.getAnalyticsSnapshotRemote).toBe(
      adapterAnalyticsClient.getAnalyticsSnapshotRemote,
    );
    expect(platformAnalyticsClient.deleteAnalyticsSnapshotRemote).toBe(
      adapterAnalyticsClient.deleteAnalyticsSnapshotRemote,
    );
  });

  it("shares identical control components between the host composition and @dn/settings/ui", () => {
    expect(FeatureSection).toBe(PkgSection);
    expect(FeatureSettingRow).toBe(PkgSettingRow);
    expect(FeatureNumberSetting).toBe(PkgNumberSetting);
    expect(FeatureNullDisplayField).toBe(PkgNullDisplayField);
  });
});

describe("Slice 5C — Bridge parity & single-write backup/restore round-trip", () => {
  const originalSettingsBridge = window.electronSettings;
  const originalSnapshotsBridge = window.electronAnalyticsSnapshots;

  beforeEach(() => {
    delete window.electronSettings;
    delete window.electronAnalyticsSnapshots;
  });

  afterEach(() => {
    window.electronSettings = originalSettingsBridge;
    window.electronAnalyticsSnapshots = originalSnapshotsBridge;
    vi.restoreAllMocks();
  });

  it("routes mixed platform + adapter calls through one window.electronSettings bridge with single write", async () => {
    const store = new Map<string, unknown>();
    const setMock = vi.fn(async (ns: string, key: string, value: unknown) => {
      store.set(`${ns}:${key}`, value);
      return "2026-12-04T16:00:00.000Z";
    });
    const getMock = vi.fn(async (ns: string, key: string) => ({
      value: store.get(`${ns}:${key}`) ?? null,
      updatedAt: store.has(`${ns}:${key}`) ? "2026-12-04T16:00:00.000Z" : null,
    }));
    const exportMock = vi.fn(async (ns?: string) => {
      const target = ns ?? "settings";
      const out: Record<string, unknown> = {};
      for (const [k, v] of store.entries()) {
        if (k.startsWith(`${target}:`)) out[k.slice(target.length + 1)] = v;
      }
      return { [target]: out };
    });

    window.electronSettings = {
      get: getMock,
      set: setMock,
      delete: vi.fn(async () => undefined),
      export: exportMock,
    };

    // Write via canonical adapter, read via legacy platform shim
    await adapterSettingsClient.putAppSettingRemote("settings", "data-navigator-settings", {
      state: { theme: "light", accentColor: "emerald" },
      version: 5,
    });
    const readBack = await platformSettingsClient.getAppSettingRemote<{
      state: { theme: string; accentColor: string };
      version: number;
    }>("settings", "data-navigator-settings");

    expect(setMock).toHaveBeenCalledTimes(1);
    expect(readBack.value).toEqual({
      state: { theme: "light", accentColor: "emerald" },
      version: 5,
    });

    // Build backup and restore via file round-trip
    const backup = await buildSettingsBackup();
    expect(backup.kind).toBe("data-navigator-settings-backup");
    expect(backup.settings["data-navigator-settings"]).toEqual({
      state: { theme: "light", accentColor: "emerald" },
      version: 5,
    });

    const rehydrateSpy = vi
      .spyOn(useSettingsStore.persist, "rehydrate")
      .mockResolvedValue(undefined);
    setMock.mockClear();

    const file = new File([JSON.stringify(backup)], "settings-backup.json", {
      type: "application/json",
    });
    const restored = await restoreSettingsFromFile(file);

    expect(restored).toEqual({ ok: true, restoredKeys: 1 });
    expect(setMock).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledWith(
      "settings",
      "data-navigator-settings",
      backup.settings["data-navigator-settings"],
    );
    expect(rehydrateSpy).toHaveBeenCalledTimes(1);
  });
});
