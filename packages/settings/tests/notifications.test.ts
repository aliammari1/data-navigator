import { describe, expect, it, vi } from "vitest";
import { createSettingsNotifier } from "../src/index.js";

describe("settings notification service", () => {
  it("uses live settings for each event and skips disabled categories", () => {
    let enabled = false;
    const show = vi.fn();
    const notifier = createSettingsNotifier({ isEnabled: () => enabled, show });
    expect(notifier.notifyUpload("done")).toBe(false);
    enabled = true;
    expect(notifier.notifyUpload("done", { kind: "success", description: "1 file" })).toBe(true);
    expect(show).toHaveBeenCalledWith("success", "done", "1 file");
  });

  it("surfaces errors by default even when disabled and allows caller options to override", () => {
    const show = vi.fn();
    const notifier = createSettingsNotifier({ isEnabled: () => false, show });
    expect(notifier.notifyError("failure")).toBe(true);
    expect(show).toHaveBeenCalledWith("error", "failure", undefined);
    expect(notifier.notifyError("quiet", { force: false })).toBe(false);
  });
});
