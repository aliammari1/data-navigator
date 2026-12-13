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

vi.mock("@/adapters/routing/host-navigation", () => ({
  useHostPathname: () => mocks.pathname,
  useHostRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/adapters/lan/lan-collab", () => ({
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

import { useCursorChatStore } from "@dn/collaboration/client";
import { TopbarPresence, useFollowStore } from "@dn/collaboration/ui";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/adapters/collab";
import type { ComponentProps } from "react";

const Link = ({ href, children, ...rest }: ComponentProps<"a">) => (
  <a href={href} {...rest}>
    {children}
  </a>
);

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
        <TopbarPresence Link={Link} />
      </TooltipProvider>,
    );
    expect(screen.getByText("Bring all here")).toBeInTheDocument();
    expect(screen.getByText("GU")).toBeInTheDocument(); // Guest User avatar
  });

  it("broadcasts current page on clicking 'Bring all here'", () => {
    render(
      <TooltipProvider>
        <TopbarPresence Link={Link} />
      </TooltipProvider>,
    );
    const button = screen.getByText("Bring all here");
    fireEvent.click(button);
    expect(mocks.broadcastCalls).toContain("/dashboard/telecom-report/overview");
  });

  it("starts following when clicking peer avatar", () => {
    render(
      <TooltipProvider>
        <TopbarPresence Link={Link} />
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
        <TopbarPresence Link={Link} />
      </TooltipProvider>,
    );
    const chatBtn = screen.getByRole("button", { name: /chat curseur/i });
    expect(chatBtn).toBeInTheDocument();
    fireEvent.click(chatBtn);
    expect(useCursorChatStore.getState().isOpen).toBe(true);
  });
});
