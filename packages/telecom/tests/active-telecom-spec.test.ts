import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTelecomSpecStore,
  type TauriTelecomSpecResponse,
  type TelecomSpecBridge,
  watchTelecomSpec,
} from "../src/domain/active-telecom-spec";

function setup() {
  let disk: TauriTelecomSpecResponse = {
    overrideYaml: "version: custom",
    overrideJson: { version: "custom" },
    hasOverride: true,
    filePath: "/synthetic/telecom-spec.config.yaml",
    parseError: null,
  };
  const api: TelecomSpecBridge = {
    load: vi.fn(async () => disk),
    preview: vi.fn(async () => ({ version: "edited" })),
    save: vi.fn(async (yaml, expected) => {
      if (expected !== (disk.hasOverride ? disk.overrideYaml : null)) {
        throw new Error("File changed elsewhere");
      }
      disk = { ...disk, overrideYaml: yaml, overrideJson: { version: "edited" } };
      return disk;
    }),
    reset: vi.fn(async () => ({
      ...disk,
      overrideYaml: "",
      overrideJson: null,
      hasOverride: false,
    })),
  };
  return {
    api,
    store: createTelecomSpecStore(() => api),
    change: (patch: Partial<TauriTelecomSpecResponse>) => {
      disk = { ...disk, ...patch };
    },
  };
}

afterEach(() => vi.useRealTimers());

describe("local telecom spec", () => {
  it("keeps last valid rules on syntax and schema errors, then recovers after a manual edit", async () => {
    const { store, change } = setup();
    await store.getState().refresh();
    const valid = store.getState().spec;
    change({ overrideYaml: "version: [", overrideJson: null, parseError: "Invalid YAML" });
    await store.getState().refresh();
    expect({ spec: store.getState().spec, error: store.getState().parseError }).toEqual({
      spec: valid,
      error: "Invalid YAML",
    });
    change({ overrideYaml: "version: 3", overrideJson: { version: 3 }, parseError: null });
    await store.getState().refresh();
    expect(store.getState().spec).toBe(valid);
    expect(store.getState().parseError).toContain("version");
    change({ overrideYaml: "version: repaired", overrideJson: { version: "repaired" } });
    await store.getState().refresh();
    expect({ version: store.getState().spec.version, error: store.getState().parseError }).toEqual({
      version: "repaired",
      error: null,
    });
  });

  it("validates the merged schema before writing anything", async () => {
    const { store, api } = setup();
    await store.getState().refresh();
    vi.mocked(api.preview).mockResolvedValue({ dailyReport: { delimiter: 42 } });
    expect(
      await store.getState().saveYaml("dailyReport:\n  delimiter: 42", "version: custom"),
    ).toBe(false);
    expect(api.save).not.toHaveBeenCalled();
  });

  it("uses the editor revision and preserves the current file on a stale save", async () => {
    const { store, change, api } = setup();
    await store.getState().refresh();
    change({ overrideYaml: "# manual\nversion: external", overrideJson: { version: "external" } });
    await store.getState().refresh();
    expect(await store.getState().saveYaml("version: edited", "version: custom")).toBe(false);
    expect((await api.load()).overrideYaml).toBe("# manual\nversion: external");
  });

  it("polls external changes, preserves unchanged spec identity, and stops on cleanup", async () => {
    vi.useFakeTimers();
    const { store, change, api } = setup();
    const stop = watchTelecomSpec(store);
    await vi.advanceTimersByTimeAsync(0);
    const first = store.getState().spec;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(store.getState().spec).toBe(first);
    change({ overrideYaml: "version: external", overrideJson: { version: "external" } });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(store.getState().spec.version).toBe("external");
    stop();
    const count = vi.mocked(api.load).mock.calls.length;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(api.load).toHaveBeenCalledTimes(count);
  });
});
