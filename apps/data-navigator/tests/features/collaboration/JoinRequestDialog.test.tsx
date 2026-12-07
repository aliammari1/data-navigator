import "@/adapters/collab";
import { JoinRequestDialog } from "@dn/collaboration/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchPendingGuests = vi.fn();
const resolvePendingGuest = vi.fn();

vi.mock("@/adapters/auth/dashboard-access", () => ({
  useDashboardAccess: () => ({
    sessionRole: "host" as const,
    permissions: { canManageUsers: true },
  }),
}));

vi.mock("@/adapters/lan/lan-collab", () => ({
  fetchPendingGuests: (...args: unknown[]) => fetchPendingGuests(...args),
  resolvePendingGuest: (...args: unknown[]) => resolvePendingGuest(...args),
  getActiveLANSettings: () => ({
    peer: { role: "host" },
  }),
  readLANSettings: () => ({
    peer: { role: "host" },
  }),
}));

const pending = (role: "viewer" | "editor") => ({
  status: 200,
  guests: [{ id: "guest-1", name: "Alice", role, requestedAt: Date.now() }],
});

describe("JoinRequestDialog polling behavior", () => {
  beforeEach(() => {
    fetchPendingGuests.mockReset();
    resolvePendingGuest.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("polls the host while a moderator is signed in, without a LAN peer connection", async () => {
    fetchPendingGuests.mockResolvedValue({ status: 200, guests: [] });

    render(<JoinRequestDialog />);

    await act(async () => {
      vi.advanceTimersByTime(9000);
    });

    // Initial tick + one per 3s interval.
    expect(fetchPendingGuests.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it("stops polling after unmount", async () => {
    fetchPendingGuests.mockResolvedValue({ status: 200, guests: [] });

    const { unmount } = render(<JoinRequestDialog />);
    await act(async () => {});
    const callsBeforeUnmount = fetchPendingGuests.mock.calls.length;

    unmount();
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });

    expect(fetchPendingGuests.mock.calls.length).toBe(callsBeforeUnmount);
  });

  it("treats a 503 (no running hub) as no pending requests", async () => {
    fetchPendingGuests.mockResolvedValue({ status: 503, guests: [] });

    render(<JoinRequestDialog />);
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.queryByText(/Demandes d'accès invité/)).not.toBeInTheDocument();
  });

  it("does not approve when picking a role; approve sends role + permissions", async () => {
    vi.useRealTimers();
    fetchPendingGuests.mockResolvedValueOnce(pending("viewer")).mockResolvedValue({
      status: 200,
      guests: [],
    });
    resolvePendingGuest.mockResolvedValue({ status: 200 });

    render(<JoinRequestDialog />);

    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "editor" }));
    expect(resolvePendingGuest).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Approve as editor/i }));
    await waitFor(() => expect(resolvePendingGuest).toHaveBeenCalledTimes(1));

    const decision = resolvePendingGuest.mock.calls[0][0];
    expect(decision).toMatchObject({ id: "guest-1", decision: "approve", role: "editor" });
    expect(decision.permissions).toContain("viewReports");
    expect(decision.permissions).toContain("uploadData");
  });
});
