import "@/adapters/collab";
import { useFollowModeController, useFollowStore } from "@dn/collaboration/ui";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPush = vi.fn();
vi.mock("@/adapters/routing/host-navigation", () => ({
  useHostRouter: () => ({ push: mockPush }),
  useHostPathname: () => "/dashboard/collaborative",
}));

const mockPeers = [
  { id: "peer-1", name: "Host User", role: "host", page: "/dashboard/telecom-report/overview" },
];

vi.mock("@/adapters/lan/lan-collab", () => ({
  getLANPeers: () => mockPeers,
  subscribeLAN: (_cb: () => void) => {
    return () => {};
  },
}));

describe("use-follow-mode", () => {
  beforeEach(() => {
    useFollowStore.getState().stopFollowing();
    mockPush.mockClear();
  });

  it("updates follow store on startFollowing and stopFollowing", () => {
    expect(useFollowStore.getState().followingPeerId).toBeNull();

    act(() => {
      useFollowStore.getState().startFollowing({ id: "peer-1", name: "Host User" });
    });

    expect(useFollowStore.getState().followingPeerId).toBe("peer-1");
    expect(useFollowStore.getState().followingPeerName).toBe("Host User");

    act(() => {
      useFollowStore.getState().stopFollowing();
    });

    expect(useFollowStore.getState().followingPeerId).toBeNull();
    expect(useFollowStore.getState().followingPeerName).toBeNull();
  });

  it("navigates to target peer page when following", () => {
    act(() => {
      useFollowStore.getState().startFollowing({ id: "peer-1", name: "Host User" });
    });

    const { result } = renderHook(() => useFollowModeController());

    expect(result.current.isFollowing).toBe(true);
    expect(result.current.followingPeerName).toBe("Host User");
    expect(mockPush).toHaveBeenCalledWith("/dashboard/telecom-report/overview");
  });
});
