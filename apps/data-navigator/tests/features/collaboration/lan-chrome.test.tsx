import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const portable = vi.hoisted(() => ({
  controlCenterProps: [] as Record<string, unknown>[],
  accessGateProps: [] as Record<string, unknown>[],
}));
const push = vi.hoisted(() => vi.fn());
const setUsername = vi.hoisted(() => vi.fn());

vi.mock("@dn/collaboration/ui", () => ({
  LanControlCenter: (props: Record<string, unknown>) => {
    portable.controlCenterProps.push(props);
    return null;
  },
  LanAccessGate: (props: Record<string, unknown>) => {
    portable.accessGateProps.push(props);
    return null;
  },
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => push }));
vi.mock("@/adapters/lan/lan-collab", () => ({ connectLAN: vi.fn(), getLANStatus: vi.fn() }));
vi.mock("@/adapters/lan/pairing", () => ({ generatePairingCode: () => "654321" }));
vi.mock("@/adapters/runtime-mode", () => ({ useCollaborationEnabled: () => true }));
vi.mock("@/components/theme-provider", () => ({ useTheme: () => ({ resolvedTheme: "dark" }) }));
vi.mock("@/composition/shell/shell/use-internet-status", () => ({ useInternetStatus: () => null }));
vi.mock("@/core/stores/collab-hub-store", () => ({
  useCollabHubStore: { getState: () => ({ setUsername }) },
}));

import { LanAccessGate, LanControlCenter } from "@/adapters/collab/lan-chrome";

describe("LAN chrome host bindings", () => {
  beforeEach(() => {
    portable.controlCenterProps.length = 0;
    portable.accessGateProps.length = 0;
    vi.clearAllMocks();
  });

  it("binds the control center to the runtime mode, connectivity probe, router and username store", () => {
    render(<LanControlCenter />);
    const [props] = portable.controlCenterProps as Array<{
      host: { connectLAN: unknown; generatePairingCode(): string };
      workspaceOnline: boolean;
      internetOnline: boolean | null;
      onNavigate(path: string): void;
      onUsernameChange(name: string): void;
    }>;
    props.onNavigate("/dashboard");
    props.onUsernameChange("Amel");
    expect({
      transportBound: typeof props.host.connectLAN,
      pairingCode: props.host.generatePairingCode(),
      workspaceOnline: props.workspaceOnline,
      internetOnline: props.internetOnline,
      pushed: push.mock.calls,
      username: setUsername.mock.calls,
    }).toEqual({
      transportBound: "function",
      pairingCode: "654321",
      workspaceOnline: true,
      internetOnline: null,
      pushed: [[{ href: "/dashboard" }]],
      username: [["Amel"]],
    });
  });

  it("forwards the admin flag unchanged to the access gate and binds the theme", () => {
    render(
      <LanAccessGate isAdmin={false}>
        <span />
      </LanAccessGate>,
    );
    const [props] = portable.accessGateProps as Array<{ isAdmin: boolean; isDark: boolean }>;
    expect({ isAdmin: props.isAdmin, isDark: props.isDark }).toEqual({
      isAdmin: false,
      isDark: true,
    });
  });
});
