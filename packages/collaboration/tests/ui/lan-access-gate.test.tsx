import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanAccessGate, type LanAccessGateHost } from "../../src/ui/components/LanAccessGate.js";

type LanSettings = ReturnType<LanAccessGateHost["readLANSettings"]>;

function createSettings(patch: Partial<LanSettings> = {}): LanSettings {
  return {
    url: "",
    room: "main",
    pairingCode: "",
    peer: { name: "Guest", role: "viewer" },
    ...patch,
  } as LanSettings;
}

function createHost(overrides: Partial<LanAccessGateHost> = {}) {
  const host: LanAccessGateHost = {
    connectLAN: vi.fn(async () => undefined),
    disconnectLAN: vi.fn(async () => undefined),
    generatePairingCode: vi.fn(() => "000000"),
    getLANAuthError: vi.fn(() => null),
    getLANStatus: vi.fn(() => "disconnected" as ReturnType<LanAccessGateHost["getLANStatus"]>),
    readLANSettings: vi.fn(() => createSettings()),
    saveLANSettings: vi.fn(),
    scanLANSubnet: vi.fn(async () => []),
    subscribeLAN: vi.fn(() => () => undefined),
    ...overrides,
  };
  return host;
}

function renderGate(host: LanAccessGateHost, isAdmin: boolean) {
  return render(
    <LanAccessGate host={host} isAdmin={isAdmin} isDark={false} onUsernameChange={vi.fn()}>
      <p>protected workspace</p>
    </LanAccessGate>,
  );
}

describe("LanAccessGate", () => {
  it("admin sees the workspace without any LAN connection attempt", () => {
    const host = createHost();
    renderGate(host, true);
    expect(screen.getByText("protected workspace")).toBeTruthy();
    expect(host.connectLAN).not.toHaveBeenCalled();
  });

  it("guest without a saved pairing is blocked from the workspace", async () => {
    const host = createHost();
    renderGate(host, false);
    await waitFor(() => expect(screen.queryByText("protected workspace")).toBeNull());
    expect(host.connectLAN).not.toHaveBeenCalled();
  });

  it("guest with a saved pairing reconnects and stays blocked when the hub rejects it", async () => {
    const saved = createSettings({ url: "ws://192.168.1.20:4000", pairingCode: "123456" });
    const host = createHost({
      readLANSettings: vi.fn(() => saved),
      connectLAN: vi.fn(async () => {
        throw new Error("Pairing code rejected");
      }),
    });
    renderGate(host, false);
    await waitFor(() => expect(host.connectLAN).toHaveBeenCalledWith(saved));
    await waitFor(() => expect(screen.queryByText("protected workspace")).toBeNull());
    expect(screen.getByText("Pairing code rejected")).toBeTruthy();
  });

  it("guest whose LAN session is already connected sees the workspace", async () => {
    const host = createHost({
      getLANStatus: vi.fn(() => "connected" as ReturnType<LanAccessGateHost["getLANStatus"]>),
    });
    renderGate(host, false);
    await waitFor(() => expect(screen.getByText("protected workspace")).toBeTruthy());
    expect(host.connectLAN).not.toHaveBeenCalled();
  });
});
