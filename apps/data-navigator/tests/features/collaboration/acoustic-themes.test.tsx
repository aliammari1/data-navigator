/**
 * @vitest-environment jsdom
 */

import {
  ACOUSTIC_THEMES,
  type AcousticThemeId,
  getAcousticTheme,
  isCollabSoundEnabled,
  playCollabSound,
  previewAcousticTheme,
  setAcousticTheme,
  setCollabSoundEnabled,
  subscribeAcousticTheme,
} from "@dn/collaboration/client";
import { NotificationsPanel } from "@dn/settings/panels";
import { SettingsHostProvider } from "@dn/settings/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { settingsHost } from "@/adapters/settings/settings-screen";

vi.mock("@/adapters/runtime-mode", () => ({
  useRuntimeMode: (selector: any) => selector({ mode: "online" }),
}));

vi.mock("@/adapters/notifications/permission", () => ({
  notificationPermission: () => "default",
  requestNotificationPermission: vi.fn(),
}));

describe("Desktop Acoustic Themes & Sound Preferences", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setCollabSoundEnabled(true);
    setAcousticTheme("bubble");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("exposes all defined acoustic themes", () => {
    expect(ACOUSTIC_THEMES.length).toBe(4);
    const ids = ACOUSTIC_THEMES.map((t) => t.id);
    expect(ids).toEqual(["bubble", "chime", "glass", "discreet"]);
  });

  it("persists theme preference to localStorage and alerts listeners", () => {
    expect(getAcousticTheme()).toBe("bubble");
    let notifyCount = 0;
    const unsub = subscribeAcousticTheme(() => {
      notifyCount++;
    });

    setAcousticTheme("chime");
    expect(getAcousticTheme()).toBe("chime");
    expect(localStorage.getItem("data-navigator:acoustic-theme")).toBe("chime");
    expect(notifyCount).toBe(1);

    setAcousticTheme("glass");
    expect(getAcousticTheme()).toBe("glass");
    expect(notifyCount).toBe(2);

    unsub();
  });

  it("plays tones safely across all themes and sound kinds without errors", () => {
    const themes: AcousticThemeId[] = ["bubble", "chime", "glass", "discreet"];
    const kinds = ["pop", "send", "reaction", "join", "mute", "unmute"] as const;

    for (const theme of themes) {
      setAcousticTheme(theme);
      for (const kind of kinds) {
        expect(() => playCollabSound(kind)).not.toThrow();
        expect(() => playCollabSound(kind, theme)).not.toThrow();
      }
      expect(() => previewAcousticTheme(theme)).not.toThrow();
    }
  });

  it("renders acoustic themes and allows switching active theme in settings panel", () => {
    render(
      <SettingsHostProvider host={settingsHost}>
        <NotificationsPanel />
      </SettingsHostProvider>,
    );

    const bubbleCard = screen.getByTestId("acoustic-theme-card-bubble");
    const chimeCard = screen.getByTestId("acoustic-theme-card-chime");
    const glassCard = screen.getByTestId("acoustic-theme-card-glass");
    const discreetCard = screen.getByTestId("acoustic-theme-card-discreet");

    expect(bubbleCard).toBeInTheDocument();
    expect(chimeCard).toBeInTheDocument();
    expect(glassCard).toBeInTheDocument();
    expect(discreetCard).toBeInTheDocument();

    // Select chime theme
    act(() => {
      fireEvent.click(chimeCard);
    });
    expect(getAcousticTheme()).toBe("chime");

    // Click preview button for glass
    const previewGlassBtn = screen.getByTestId("preview-sound-glass");
    expect(() => {
      fireEvent.click(previewGlassBtn);
    }).not.toThrow();

    // Test sample button
    const reactionSampleBtn = screen.getByTestId("preview-kind-reaction");
    expect(() => {
      fireEvent.click(reactionSampleBtn);
    }).not.toThrow();
  });
});
