import { describe, expect, it } from "vitest";
import { buildLANCommand, type LANSettings, makeJoinHttpUrl } from "@/platform/lan/lan-collab";

function settingsWithUrl(url: string): LANSettings {
  return {
    url,
    room: "telecom-default",
    pairingCode: "",
    peer: { id: "p1", name: "Me", role: "editor", color: "#000", active: true },
  };
}

describe("buildLANCommand", () => {
  it("defaults to port 1234 when no URL is set", () => {
    expect(buildLANCommand(settingsWithUrl(""))).toContain("PORT=1234");
  });

  it("extracts the port from a valid ws:// URL", () => {
    expect(buildLANCommand(settingsWithUrl("ws://192.168.1.20:5678"))).toContain("PORT=5678");
  });

  it("defaults to port 1234 for a valid URL with no explicit port", () => {
    expect(buildLANCommand(settingsWithUrl("ws://192.168.1.20"))).toContain("PORT=1234");
  });

  // Regression: `settings.url` is a live-typed field (LanControlCenter's
  // "Server address" input), so this is called on every keystroke, including
  // while the value is an incomplete/invalid URL. `new URL()` used to throw
  // straight through render, crashing the whole component to the nearest
  // error boundary.
  it("falls back to port 1234 instead of throwing on an invalid URL", () => {
    expect(() => buildLANCommand(settingsWithUrl("w"))).not.toThrow();
    expect(buildLANCommand(settingsWithUrl("w"))).toContain("PORT=1234");

    expect(() => buildLANCommand(settingsWithUrl("ws:"))).not.toThrow();
    expect(buildLANCommand(settingsWithUrl("ws:"))).toContain("PORT=1234");

    expect(() => buildLANCommand(settingsWithUrl("taskkill /PID 16756 /F"))).not.toThrow();
  });

  it("includes the pairing code, defaulting to 123456 when unset", () => {
    expect(buildLANCommand(settingsWithUrl(""))).toContain("PAIRING_CODE=123456");
    const settings = { ...settingsWithUrl(""), pairingCode: "999888" };
    expect(buildLANCommand(settings)).toContain("PAIRING_CODE=999888");
  });
});

describe("makeJoinHttpUrl", () => {
  it("keeps a same-PC loopback link for local collaboration", async () => {
    const url = new URL(await makeJoinHttpUrl(settingsWithUrl("ws://127.0.0.1:1234")));

    expect(url.hostname).toBe("127.0.0.1");
    expect(url.pathname).toBe("/guest/join");
    expect(url.searchParams.has("token")).toBe(true);
  });
});

describe("follow-me requests", () => {
  it("allows requesting follow-me and clears recipient inbox on accept", async () => {
    const {
      requestFollowMe,
      broadcastFollowMe,
      acceptFollowMe,
      declineFollowMe,
      readFollowRequest,
      readLANSettings,
      saveLANSettings,
    } = await import("@/platform/lan/lan-collab");

    const settings = readLANSettings();
    saveLANSettings({
      ...settings,
      peer: {
        id: "test-recipient",
        name: "Recipient",
        role: "editor",
        color: "#fff",
        active: true,
      },
    });

    // Request from someone else to test-recipient
    requestFollowMe("test-recipient", "/dashboard/telecom-report/overview");

    const incoming = readFollowRequest();
    expect(incoming).not.toBeNull();
    expect(incoming?.toPage).toBe("/dashboard/telecom-report/overview");

    // Accept clears the recipient's inbox
    if (incoming) {
      acceptFollowMe(incoming);
    }
    expect(readFollowRequest()).toBeNull();
  });

  it("broadcastFollowMe delivers to all and clears on decline", async () => {
    const {
      broadcastFollowMe,
      declineFollowMe,
      readFollowRequest,
      readLANSettings,
      saveLANSettings,
    } = await import("@/platform/lan/lan-collab");

    const settings = readLANSettings();
    // Broadcaster is the host
    saveLANSettings({
      ...settings,
      peer: { id: "host-broadcaster", name: "Host", role: "host", color: "#000", active: true },
    });

    broadcastFollowMe("/dashboard/telecom-report/canals");

    // Receiver is a different peer in the room
    saveLANSettings({
      ...settings,
      peer: { id: "peer-receiver", name: "Receiver", role: "viewer", color: "#fff", active: true },
    });

    const broadcast = readFollowRequest();
    expect(broadcast).not.toBeNull();
    expect(broadcast?.toPage).toBe("/dashboard/telecom-report/canals");

    if (broadcast) {
      declineFollowMe(broadcast);
    }
    expect(readFollowRequest()).toBeNull();
  });
});
