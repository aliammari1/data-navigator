/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  peers: [
    {
      id: "peer-host",
      name: "Host User",
      role: "host",
      color: "#3b82f6",
      active: true,
      page: "/dashboard/telecom-report/overview",
    },
  ],
  settings: {
    peer: { id: "my-id", name: "Guest User", role: "viewer" },
    room: "collab-room",
  },
  watchers: new Set<() => void>(),
}));

vi.mock("@/platform/runtime-mode", () => ({
  useCollaborationEnabled: () => true,
}));

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANPeers: () => mocks.peers,
  readLANSettings: () => mocks.settings,
  subscribeLAN: (fn: () => void) => {
    mocks.watchers.add(fn);
    return () => mocks.watchers.delete(fn);
  },
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { TabCollabTrigger } from "@/features/collaboration/components/TabCollabTrigger";
import { useTabCollabDialogStore } from "@/features/collaboration/stores/tab-collab-dialog-store";

describe("TabCollabTrigger", () => {
  beforeEach(() => {
    useTabCollabDialogStore.getState().closeDialog();
  });

  it("renders live peer indicators when peers are on the tab", () => {
    render(
      <TooltipProvider>
        <TabCollabTrigger href="/dashboard/telecom-report/overview" title="Vue d'ensemble" />
      </TooltipProvider>,
    );

    const button = screen.getByRole("button", {
      name: /collaboration (et filtres )?pour vue d'ensemble/i,
    });
    expect(button).toBeInTheDocument();
    expect(screen.getByText("HU")).toBeInTheDocument(); // Host User initials
  });

  it("opens the dialog on clicking the trigger button", () => {
    render(
      <TooltipProvider>
        <TabCollabTrigger href="/dashboard/telecom-report/overview" title="Vue d'ensemble" />
      </TooltipProvider>,
    );

    const button = screen.getByRole("button", {
      name: /collaboration (et filtres )?pour vue d'ensemble/i,
    });
    fireEvent.click(button);

    const state = useTabCollabDialogStore.getState();
    expect(state.isOpen).toBe(true);
    expect(state.params?.title).toBe("Vue d'ensemble");
    expect(state.params?.href).toBe("/dashboard/telecom-report/overview");
  });
});
