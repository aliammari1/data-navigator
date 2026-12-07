import { ConnectionPanel } from "@dn/settings/panels";
import { SettingsHostProvider } from "@dn/settings/ui";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { settingsHost } from "@/adapters/settings/settings-screen";

const { disconnectLAN } = vi.hoisted(() => ({ disconnectLAN: vi.fn(async () => {}) }));
vi.mock("@/adapters/lan/lan-collab", () => ({ disconnectLAN }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const runtimeWindow = window as Window & {
  electronRuntime?: { setMode: (mode: "offline" | "online") => Promise<"offline" | "online"> };
};

beforeEach(() => {
  useRuntimeMode.getState().setMode("offline");
  runtimeWindow.electronRuntime = { setMode: vi.fn(async (mode) => mode) };
  disconnectLAN.mockClear();
});

afterEach(() => {
  cleanup();
  delete runtimeWindow.electronRuntime;
});

describe("ConnectionPanel", () => {
  it("switches modes without opening a collaboration session", async () => {
    render(
      <SettingsHostProvider host={settingsHost}>
        <ConnectionPanel />
      </SettingsHostProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Invités sur le LAN/i }));
    await waitFor(() => expect(useRuntimeMode.getState().mode).toBe("online"));
    expect(runtimeWindow.electronRuntime?.setMode).toHaveBeenCalledWith("online");
    expect(disconnectLAN).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Seul \(défaut\)/i }));
    await waitFor(() => expect(useRuntimeMode.getState().mode).toBe("offline"));
    expect(disconnectLAN).toHaveBeenCalledOnce();
  });
});
