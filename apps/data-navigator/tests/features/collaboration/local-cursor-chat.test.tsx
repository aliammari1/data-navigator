/**
 * @vitest-environment jsdom
 */
import "@/adapters/collab";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  return {
    publishedChat: [] as string[],
    clearedChatCount: 0,
    lanStatus: "connected" as "off" | "connecting" | "connected",
    lanSettings: {
      peer: {
        id: "p1",
        name: "Test User",
        role: "host",
        color: "#10b981",
      },
    },
  };
});

vi.mock("@/adapters/runtime-mode", () => ({
  useCollaborationEnabled: () => true,
  useRuntimeMode: (selector: (s: { mode: string }) => unknown) => selector({ mode: "online" }),
}));

vi.mock("@/adapters/routing/host-navigation", () => ({
  useHostRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useHostPathname: () => "/dashboard/collaborative",
}));

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => "/dashboard/collaborative",
  useNavigate: () => vi.fn(),
}));

vi.mock("@/adapters/lan/lan-collab", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/adapters/lan/lan-collab")>();
  return {
    ...actual,
    getLANStatus: () => mocks.lanStatus,
    getLANPeers: () => [],
    getActiveLANSettings: () => null,
    readLANSettings: () => ({
      url: mocks.lanStatus === "connected" ? "ws://127.0.0.1:1234" : "",
      room: "r",
      pairingCode: "123456",
      ...mocks.lanSettings,
    }),
    subscribeLAN: (_fn: () => void) => () => {},
    publishCursorChat: (msg: string) => {
      mocks.publishedChat.push(msg);
    },
    clearCursorChat: () => {
      mocks.clearedChatCount++;
    },
  };
});

import { useCursorChatStore } from "@dn/collaboration/client";
import { LocalCursorChat } from "@dn/collaboration/ui";
import { CollabShellBar } from "@/composition/shell/components/collab-shell-bar";

function renderCursorChatUi() {
  return render(
    <>
      <CollabShellBar />
      <LocalCursorChat />
    </>,
  );
}

describe("LocalCursorChat Component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.publishedChat = [];
    mocks.clearedChatCount = 0;
    mocks.lanStatus = "connected";
    useCursorChatStore.getState().closeChat();
  });

  afterEach(() => {
    vi.useRealTimers();
    useCursorChatStore.getState().closeChat();
  });

  it("renders the invités LAN control when online mode is on", () => {
    mocks.lanStatus = "connected";
    renderCursorChatUi();
    expect(screen.getByTestId("lan-status-trigger")).toBeInTheDocument();
  });

  it("opens invités panel from the shell bar", () => {
    mocks.lanStatus = "off";
    renderCursorChatUi();
    act(() => {
      fireEvent.click(screen.getByTestId("lan-status-trigger"));
    });
    expect(screen.getByText("Inviter sur le réseau local")).toBeInTheDocument();
  });

  it("opens cursor chat via keyboard when LAN is connected", () => {
    mocks.lanStatus = "connected";
    render(<LocalCursorChat />);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", altKey: true }));
    });
    act(() => {
      vi.runOnlyPendingTimers();
    });

    const input = screen.getByTestId("local-cursor-chat-input");
    expect(input).toBeInTheDocument();
    expect(screen.getByText("Test User")).toBeInTheDocument();
  });

  it("opens cursor chat when pressing 'c' key outside inputs", () => {
    render(<LocalCursorChat />);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "c" }));
    });
    act(() => {
      vi.runOnlyPendingTimers();
    });

    expect(screen.getByTestId("local-cursor-chat-input")).toBeInTheDocument();
  });

  it("opens cursor chat when pressing Alt + C shortcut", () => {
    render(<LocalCursorChat />);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", altKey: true }));
    });
    act(() => {
      vi.runOnlyPendingTimers();
    });

    expect(screen.getByTestId("local-cursor-chat-input")).toBeInTheDocument();
  });

  it("opens cursor chat when pressing '/' key outside inputs", () => {
    render(<LocalCursorChat />);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));
    });
    act(() => {
      vi.runOnlyPendingTimers();
    });

    expect(screen.getByTestId("local-cursor-chat-input")).toBeInTheDocument();
  });

  it("does not trigger chat when pressing 'c' inside an input element", () => {
    const inputEl = document.createElement("input");
    document.body.appendChild(inputEl);
    inputEl.focus();

    render(<LocalCursorChat />);

    act(() => {
      inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }));
    });

    expect(screen.queryByTestId("local-cursor-chat-input")).toBeNull();
    document.body.removeChild(inputEl);
  });

  it("publishes typed text in real time and submits on Enter", () => {
    render(<LocalCursorChat />);

    // Open via Alt+C
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", altKey: true }));
    });

    const input = screen.getByTestId("local-cursor-chat-input");

    // Type a message
    act(() => {
      fireEvent.change(input, { target: { value: "Hello everyone!" } });
    });

    expect(mocks.publishedChat).toContain("Hello everyone!");

    // Submit via form submit / Enter
    const form = input.closest("form");
    expect(form).not.toBeNull();

    act(() => {
      if (form) fireEvent.submit(form);
    });

    // Sent bubble is now visible
    expect(screen.getByText("Hello everyone!")).toBeInTheDocument();
    expect(screen.queryByTestId("local-cursor-chat-input")).toBeNull();

    // After 5s timeout, message fades and clears
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.queryByText("Hello everyone!")).toBeNull();
    expect(mocks.clearedChatCount).toBeGreaterThan(0);
  });

  it("closes and clears on Escape keydown", () => {
    render(<LocalCursorChat />);

    act(() => {
      useCursorChatStore.getState().openChat();
    });

    const input = screen.getByTestId("local-cursor-chat-input");

    act(() => {
      fireEvent.change(input, { target: { value: "Draft message" } });
    });

    act(() => {
      fireEvent.keyDown(input, { key: "Escape" });
    });

    expect(screen.queryByTestId("local-cursor-chat-input")).toBeNull();
    expect(mocks.clearedChatCount).toBeGreaterThan(0);
  });

  it("sends quick reaction when clicking a reaction chip", () => {
    mocks.lanStatus = "connected";
    render(<LocalCursorChat />);

    act(() => {
      useCursorChatStore.getState().openChat();
    });

    const reactionBtn = screen.getByTestId("quick-reaction-Validé");
    expect(reactionBtn).toBeInTheDocument();

    act(() => {
      fireEvent.click(reactionBtn);
    });

    expect(mocks.publishedChat).toContain("🚀 Validé");
    expect(screen.getByText("🚀 Validé")).toBeInTheDocument();
    expect(screen.queryByTestId("local-cursor-chat-input")).toBeNull();
  });
});
