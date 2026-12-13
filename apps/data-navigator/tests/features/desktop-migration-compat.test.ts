/**
 * Slice 5F contraction tests: the legacy `@/composition/desktop` and `@/composition/shell`
 * store/layout forwarding paths are gone. The app owns exactly one bound instance of each store,
 * shared by the chrome host, with the frozen persisted keys unchanged.
 */

import { describe, expect, it } from "vitest";
import { desktopChromeHost } from "@/adapters/desktop";
import { STORAGE_KEYS } from "@/adapters/storage";
import * as coreDesktopStore from "@/core/stores/desktop-store";
import * as coreShellStore from "@/core/stores/shell-store";

describe("desktop slice contraction", () => {
  it("binds one desktop store instance to both app consumers and the package chrome host", () => {
    expect({
      desktop: desktopChromeHost.desktop.useDesktopStore === coreDesktopStore.useDesktopStore,
      actions: desktopChromeHost.desktop.useDesktopActions === coreDesktopStore.useDesktopActions,
    }).toEqual({ desktop: true, actions: true });
  });

  it("keeps the frozen persisted keys on the bound stores", () => {
    expect({
      desktop: coreDesktopStore.useDesktopStore.persist.getOptions().name,
      shell: coreShellStore.useShellStore.persist.getOptions().name,
      keys: [STORAGE_KEYS.desktop, STORAGE_KEYS.shell],
    }).toEqual({
      desktop: "data-navigator-desktop",
      shell: "data-navigator-shell",
      keys: ["data-navigator-desktop", "data-navigator-shell"],
    });
  });

  it("omits unregistered apps through the app-bound registry", () => {
    expect(
      coreDesktopStore.useDesktopStore.getState().openApp("definitely-not-registered"),
    ).toBeUndefined();
  });
});
