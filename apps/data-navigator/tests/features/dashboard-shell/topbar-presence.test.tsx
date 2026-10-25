/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard/telecom-report/overview",
  lanStatus: "connected" as "off" | "connecting" | "connected" | "error",
  peers: [
    {
      id: "peer-host",
      name: "Host User",
      role: "host",
      color: "#3b82f6",
      active: true,
      page: "/dashboard",
    },
    {
      id: "peer-guest",
      name: "Guest User",
      role: "viewer",
      color: "#10b981",
      active: true,
      page: "/dashboard/telecom-report/canals",
    },
  ],
  settings: {
    peer: { id: "peer-host", name: "Host User", role: "host" },
    room: "collab-room",
  },
  broadcastCalls: [] as string[],
  watchers: new Set<() => void>(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANStatus: () => mocks.lanStatus,
  getLANPeers: () => mocks.peers,
  readLANSettings: () => mocks.settings,
  broadcastFollowMe: (page: string) => {
    mocks.broadcastCalls.push(page);
  },
  subscribeLAN: (fn: () => void) => {
    mocks.watchers.add(fn);
    return () => mocks.watchers.delete(fn);
  },
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { useFollowStore } from "@/features/collaboration/hooks/use-follow-mode";
import { useCursorChatStore } from "@/features/collaboration/stores/cursor-chat-store";
import { TopbarPresence } from "@/features/dashboard-shell/topbar/topbar-presence";

describe("TopbarPresence", () => {
  beforeEach(() => {
    mocks.broadcastCalls = [];
    mocks.push.mockReset();
    useFollowStore.getState().stopFollowing();
    mocks.lanStatus = "connected";
    mocks.peers = [
      {
        id: "peer-host",
        name: "Host User",
        role: "host",
        color: "#3b82f6",
        active: true,
        page: "/dashboard",
      },
      {
        id: "peer-guest",
        name: "Guest User",
        role: "viewer",
        color: "#10b981",
        active: true,
        page: "/dashboard/telecom-report/canals",
      },
    ];
  });

  it("renders guest avatar and host broadcast button when host", () => {
    render(
      <TooltipProvider>
        <TopbarPresence />
      </TooltipProvider>,
    );
    expect(screen.getByText("Bring all here")).toBeInTheDocument();
    expect(screen.getByText("GU")).toBeInTheDocument(); // Guest User avatar
  });

  it("broadcasts current page on clicking 'Bring all here'", () => {
    render(
      <TooltipProvider>
        <TopbarPresence />
      </TooltipProvider>,
    );
    const button = screen.getByText("Bring all here");
    fireEvent.click(button);
    expect(mocks.broadcastCalls).toContain("/dashboard/telecom-report/overview");
  });

  it("starts following when clicking peer avatar", () => {
    render(
      <TooltipProvider>
        <TopbarPresence />
      </TooltipProvider>,
    );
    const avatarButton = screen.getByText("GU").closest("button");
    expect(avatarButton).not.toBeNull();
    if (avatarButton) fireEvent.click(avatarButton);

    expect(useFollowStore.getState().followingPeerId).toBe("peer-guest");
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/telecom-report/canals");
  });

  it("renders Chat trigger and opens cursor chat on click", () => {
    render(
      <TooltipProvider>
        <TopbarPresence />
      </TooltipProvider>,
    );
    const chatBtn = screen.getByRole("button", { name: /chat curseur/i });
    expect(chatBtn).toBeInTheDocument();
    fireEvent.click(chatBtn);
    expect(useCursorChatStore.getState().isOpen).toBe(true);
  });
});
