/**
 * @vitest-environment jsdom
 */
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

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANStatus: () => mocks.lanStatus,
  readLANSettings: () => mocks.lanSettings,
  subscribeLAN: (_fn: () => void) => {
    return () => {};
  },
  publishCursorChat: (msg: string) => {
    mocks.publishedChat.push(msg);
  },
  clearCursorChat: () => {
    mocks.clearedChatCount++;
  },
}));

import { LocalCursorChat } from "@/features/collaboration/components/LocalCursorChat";
import { useCursorChatStore } from "@/features/collaboration/stores/cursor-chat-store";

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

  it("renders the floating dock button", () => {
    render(<LocalCursorChat />);
    const dockBtn = screen.getByTestId("local-cursor-chat-button");
    expect(dockBtn).toBeInTheDocument();
  });

  it("opens cursor chat when clicking the floating dock button", () => {
    render(<LocalCursorChat />);
    const dockBtn = screen.getByTestId("local-cursor-chat-button");

    act(() => {
      fireEvent.click(dockBtn);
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
});
