/**
 * Host bindings for the portable LAN control center and access gate: native LAN
 * transport, runtime mode, connectivity probe, router and the collaboration
 * display-name store.
 */
import {
  type LanAccessGateProps,
  type LanControlCenterHost,
  LanAccessGate as PortableLanAccessGate,
  LanControlCenter as PortableLanControlCenter,
} from "@dn/collaboration/ui";
import { useNavigate } from "@tanstack/react-router";
import * as lanCollab from "@/adapters/lan/lan-collab";
import { generatePairingCode } from "@/adapters/lan/pairing";
import { useCollaborationEnabled } from "@/adapters/runtime-mode";
import { useTheme } from "@/components/theme-provider";
import { useInternetStatus } from "@/composition/shell/shell/use-internet-status";
import { useCollabHubStore } from "@/core/stores/collab-hub-store";

const lanHost: LanControlCenterHost = { ...lanCollab, generatePairingCode };

function setCollabUsername(name: string) {
  useCollabHubStore.getState().setUsername(name);
}

export function LanControlCenter() {
  const navigate = useNavigate();
  return (
    <PortableLanControlCenter
      host={lanHost}
      workspaceOnline={useCollaborationEnabled()}
      internetOnline={useInternetStatus()}
      onNavigate={(path) => void navigate({ href: path })}
      onUsernameChange={setCollabUsername}
    />
  );
}

export function LanAccessGate(props: Pick<LanAccessGateProps, "children" | "isAdmin">) {
  const { resolvedTheme } = useTheme();
  return (
    <PortableLanAccessGate
      {...props}
      host={lanHost}
      isDark={resolvedTheme === "dark"}
      onUsernameChange={setCollabUsername}
    />
  );
}
