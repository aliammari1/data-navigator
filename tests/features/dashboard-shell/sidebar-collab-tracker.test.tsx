/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard/telecom-report/overview",
  lanStatus: "connected" as "off" | "connecting" | "connected" | "error",
  onlineMode: true,
  peers: [
    {
      id: "peer-1",
      name: "Alice Host",
      role: "host",
      color: "#3b82f6",
      active: true,
      page: "/dashboard",
    },
    {
      id: "peer-2",
      name: "Bob Guest",
      role: "editor",
      color: "#10b981",
      active: true,
      page: "/dashboard/telecom-report/overview",
    },
  ],
  settings: {
    peer: { id: "peer-1", name: "Alice Host", role: "host" },
    room: "collab-room",
  },
  watchers: new Set<() => void>(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
}));

vi.mock("@/platform/runtime-mode", () => ({
  useRuntimeMode: (selector: (s: { mode: string }) => boolean) =>
    selector({ mode: mocks.onlineMode ? "online" : "offline" }),
}));

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANStatus: () => mocks.lanStatus,
  getLANPeers: () => mocks.peers,
  readLANSettings: () => mocks.settings,
  subscribeLAN: (fn: () => void) => {
    mocks.watchers.add(fn);
    return () => mocks.watchers.delete(fn);
  },
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarCollabTracker } from "@/features/dashboard-shell/nav/sidebar-collab-tracker";

describe("SidebarCollabTracker", () => {
  beforeEach(() => {
    mocks.lanStatus = "connected";
    mocks.onlineMode = true;
  });

  it("renders live session details in expanded mode", () => {
    render(
      <TooltipProvider>
        <SidebarCollabTracker collapsed={false} />
      </TooltipProvider>,
    );
    expect(screen.getByText("Session LAN")).toBeInTheDocument();
    expect(screen.getByText("2 participants")).toBeInTheDocument();
    expect(screen.getByText("En direct")).toBeInTheDocument();
    expect(screen.getByText("BG")).toBeInTheDocument(); // Bob Guest avatar initials
  });

  it("renders compact icon in collapsed mode", () => {
    render(
      <TooltipProvider>
        <SidebarCollabTracker collapsed={true} />
      </TooltipProvider>,
    );
    const link = screen.getByRole("link", { name: /collaboration multi-utilisateurs/i });
    expect(link).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("renders nothing when offline and disconnected", () => {
    mocks.lanStatus = "off";
    mocks.onlineMode = false;
    mocks.peers = [];
    const { container } = render(<SidebarCollabTracker collapsed={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing in offline workspace mode even when LAN peers remain", () => {
    mocks.lanStatus = "connected";
    mocks.onlineMode = false;
    const { container } = render(<SidebarCollabTracker collapsed={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
