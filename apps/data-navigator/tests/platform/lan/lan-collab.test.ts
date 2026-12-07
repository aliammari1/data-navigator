import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLANCommand,
  fetchPendingGuests,
  type LANSettings,
  makeJoinHttpUrl,
  resolvePendingGuest,
} from "@/adapters/lan/lan-collab";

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

describe("native host binding for guest approval", () => {
  const installBridge = (running: boolean, extra: Record<string, unknown> = {}) => {
    Object.assign(window, {
      electronCollab: {
        status: async () => ({
          running,
          port: running ? 4321 : null,
          websocketUrls: running ? ["wss://192.0.2.7:4321"] : [],
        }),
        ...extra,
      },
    });
  };

  afterEach(() => {
    Reflect.deleteProperty(window, "electronCollab");
    vi.unstubAllGlobals();
  });

  it("moderates over the app's own IPC bridge and never makes a network request", async () => {
    const guestPending = vi.fn(async () => [
      { id: "g", name: "A", role: "viewer", requestedAt: 1 },
    ]);
    const guestResolve = vi.fn(async () => ({ ok: true }));
    installBridge(true, { guestPending, guestResolve });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const pending = await fetchPendingGuests();
    const decision = {
      id: "g",
      decision: "approve" as const,
      role: "editor" as const,
      permissions: ["viewReports"],
    };
    const approved = await resolvePendingGuest(decision);

    expect({
      pending: pending.guests.length,
      approved: approved.status,
      sent: guestResolve.mock.calls[0],
      fetches: fetchMock.mock.calls.length,
    }).toEqual({ pending: 1, approved: 200, sent: [decision], fetches: 0 });
  });

  it("reports the hub's refusal status and unavailability without throwing", async () => {
    installBridge(true, {
      guestPending: async () => {
        throw new Error("The LAN hub is not running.");
      },
      guestResolve: async () => {
        throw new Error("409 already resolved");
      },
    });
    const failed = await resolvePendingGuest({ id: "g", decision: "deny" });
    expect([(await fetchPendingGuests()).status, failed.status]).toEqual([503, 409]);
  });

  it("builds invites on the hub port and scheme without embedding the pairing code", async () => {
    installBridge(true);
    const settings = { ...settingsWithUrl("wss://192.0.2.7:4321"), pairingCode: "482913" };
    const url = new URL(await makeJoinHttpUrl(settings));
    const payload = JSON.parse(
      atob(
        (url.searchParams.get("token") ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"),
      ),
    );

    expect({
      origin: url.origin,
      path: url.pathname,
      hasCode: "pairingCode" in payload || url.href.includes("482913"),
    }).toEqual({ origin: "https://192.0.2.7:4321", path: "/guest/join", hasCode: false });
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
    } = await import("@/adapters/lan/lan-collab");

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
    } = await import("@/adapters/lan/lan-collab");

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
