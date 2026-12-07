import { type ChatMessage, useMoudirChatStore } from "@dn/ai-assistant/client";
import { MoudirMessageBubble } from "@dn/ai-assistant/components";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";

installMoudirChatHost();

const message: ChatMessage = {
  id: "assistant-1",
  role: "assistant",
  content: "",
  parts: [],
  status: "done",
  createdAt: 0,
  datasetId: null,
};

const originalState = useMoudirChatStore.getState();
afterEach(() => {
  cleanup();
  useMoudirChatStore.setState(originalState);
});

describe("Moudir empty response", () => {
  it("explains an empty completed response and offers a retry", () => {
    render(<MoudirMessageBubble isLastAssistant message={message} />);
    expect(screen.getByRole("status").textContent).toContain("Aucune réponse reçue.");
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
  });

  it("shows an interrupted message after an empty cancellation", () => {
    render(<MoudirMessageBubble isLastAssistant message={{ ...message, status: "error" }} />);
    expect(screen.getByRole("status").textContent).toContain("Réponse interrompue.");
  });

  it("shows progress while waiting for the first response", () => {
    render(<MoudirMessageBubble isLastAssistant message={{ ...message, status: "streaming" }} />);
    expect(screen.getByText("Réflexion en cours…")).toBeTruthy();
    expect(screen.queryByText("Aucune réponse reçue.")).toBeNull();
  });

  it("allows retrying a displayed error while the store is in error state", () => {
    const regenerateLast = vi.fn();
    useMoudirChatStore.setState({ status: "error", regenerateLast });
    render(
      <MoudirMessageBubble
        isLastAssistant
        message={{ ...message, status: "error", error: "Aucune réponse du modèle." }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(regenerateLast).toHaveBeenCalledOnce();
  });
});
