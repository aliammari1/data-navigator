import { describe, expect, it, vi } from "vitest";
import { createSettingsBackupService } from "../src/index.js";

function adapter() {
  return {
    namespace: "settings",
    persistKey: "data-navigator-settings",
    exportSettings: vi.fn().mockResolvedValue({ settings: { key: 1 } }),
    writeSetting: vi.fn().mockResolvedValue(undefined),
    currentState: vi.fn(() => ({ theme: "dark" })),
    rehydrate: vi.fn().mockResolvedValue(undefined),
  };
}

describe("settings backup service", () => {
  it("exports durable values and falls back to current state when empty", async () => {
    const host = adapter();
    const service = createSettingsBackupService(host);
    expect((await service.build()).settings).toEqual({ key: 1 });
    host.exportSettings.mockResolvedValue({});
    expect((await service.build()).settings).toEqual({
      "data-navigator-settings": { state: { theme: "dark" }, version: 0 },
    });
  });

  it("rejects prototype-pollution keys in backup payloads", async () => {
    const host = adapter();
    const settings = JSON.parse('{"__proto__":{"polluted":true},"a":1}') as Record<string, unknown>;
    const result = await createSettingsBackupService(host).restore({ settings });
    expect(result).toEqual({ ok: false, error: 'Invalid setting key "__proto__".' });
    expect(host.writeSetting).not.toHaveBeenCalled();
  });

  it("rejects malformed persisted state before writing it", async () => {
    const host = adapter();
    const result = await createSettingsBackupService(host).restore({
      settings: { "data-navigator-settings": { state: { theme: "invalid" }, version: 0 } },
    });
    expect(result).toEqual({ ok: false, error: "Settings payload failed validation." });
    expect(host.writeSetting).not.toHaveBeenCalled();
  });

  it("writes each row in order and rehydrates after success", async () => {
    const host = adapter();
    const result = await createSettingsBackupService(host).restore({ settings: { a: 1, b: 2 } });
    expect(result).toEqual({ ok: true, restoredKeys: 2 });
    expect(host.writeSetting.mock.calls).toEqual([
      ["settings", "a", 1],
      ["settings", "b", 2],
    ]);
    expect(host.rehydrate).toHaveBeenCalledOnce();
  });

  it("stops on write failure and keeps rehydration best effort", async () => {
    const host = adapter();
    host.writeSetting.mockRejectedValueOnce(new Error("disk"));
    expect(await createSettingsBackupService(host).restore({ settings: { a: 1, b: 2 } })).toEqual({
      ok: false,
      error: 'Failed to write setting "a".',
    });
    expect(host.rehydrate).not.toHaveBeenCalled();
  });
});
