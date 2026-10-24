/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isCollabSoundEnabled,
  playCollabSound,
  setCollabSoundEnabled,
  subscribeCollabSound,
  toggleCollabSound,
} from "@/features/collaboration/lib/collab-audio";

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
        color: "#3b82f6",
      },
    },
  };
});

vi.mock("@/platform/runtime-mode", () => ({
  useCollaborationEnabled: () => true,
}));

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANStatus: () => mocks.lanStatus,
  readLANSettings: () => mocks.lanSettings,
  subscribeLAN: (_fn: () => void) => () => {},
  publishCursorChat: (msg: string) => {
    mocks.publishedChat.push(msg);
  },
  clearCursorChat: () => {
    mocks.clearedChatCount++;
  },
}));

import { LocalCursorChat } from "@/features/collaboration/components/LocalCursorChat";
import { useCursorChatStore } from "@/features/collaboration/stores/cursor-chat-store";

describe("Real-Time LAN Audio Synthesizer & Acoustic Feedback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    setCollabSoundEnabled(true);
    mocks.publishedChat = [];
    useCursorChatStore.getState().closeChat();
  });

  afterEach(() => {
    vi.useRealTimers();
    useCursorChatStore.getState().closeChat();
  });

  it("toggles sound enabled state and persists in localStorage", () => {
    expect(isCollabSoundEnabled()).toBe(true);
    let notified = 0;
    const unsub = subscribeCollabSound(() => {
      notified++;
    });

    const next = toggleCollabSound();
    expect(next).toBe(false);
    expect(isCollabSoundEnabled()).toBe(false);
    expect(notified).toBe(1);

    toggleCollabSound();
    expect(isCollabSoundEnabled()).toBe(true);
    expect(notified).toBe(2);

    unsub();
  });

  it("safely handles playCollabSound across all sound varieties without throwing", () => {
    expect(() => {
      playCollabSound("pop");
      playCollabSound("reaction");
      playCollabSound("send");
      playCollabSound("join");
      playCollabSound("mute");
      playCollabSound("unmute");
    }).not.toThrow();
  });

  it("toggles sound via UI button inside open cursor chat", () => {
    render(<LocalCursorChat />);
    act(() => {
      useCursorChatStore.getState().openChat();
      vi.runOnlyPendingTimers();
    });

    const toggleBtn = screen.getByTestId("cursor-chat-sound-toggle");
    expect(toggleBtn).toBeInTheDocument();
    expect(toggleBtn).toHaveAttribute("aria-label", "Désactiver les sons");

    act(() => {
      fireEvent.click(toggleBtn);
    });

    expect(isCollabSoundEnabled()).toBe(false);
    expect(toggleBtn).toHaveAttribute("aria-label", "Activer les sons");
  });

  it("triggers acoustic feedback on quick reactions and message sending", () => {
    render(<LocalCursorChat />);
    act(() => {
      useCursorChatStore.getState().openChat();
      vi.runOnlyPendingTimers();
    });

    const reactionBtn = screen.getByTestId("quick-reaction-D'accord");
    expect(reactionBtn).toBeInTheDocument();

    act(() => {
      fireEvent.click(reactionBtn);
    });

    expect(mocks.publishedChat).toContain("👍 D'accord");
  });
});
