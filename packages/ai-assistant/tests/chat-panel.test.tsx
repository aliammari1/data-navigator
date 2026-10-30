import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { MoudirChatPanel } from "../src/components/MoudirChatPanel.js";
import type { AIProvider, ChatMessage } from "../src/contracts/index.js";

afterEach(() => {
  cleanup();
});

class MockAIProvider implements AIProvider {
  getModelInfo() {
    return { id: "test-model", name: "Mock Local LLM", contextWindow: 4096, isLocal: true };
  }
  async generate(messages: ChatMessage[]): Promise<string> {
    const lastUserMessage = messages[messages.length - 1]?.content ?? "";
    return `Analysis response for: ${lastUserMessage}`;
  }
}

describe("MoudirChatPanel", () => {
  it("renders header, empty state, and handles user questions", async () => {
    const provider = new MockAIProvider();
    render(<MoudirChatPanel provider={provider} />);

    expect(screen.getByText("Moudir AI Co-Pilot")).toBeDefined();
    expect(screen.getByText(/Model: Mock Local LLM/i)).toBeDefined();

    const input = screen.getByTestId("moudir-input");
    const sendBtn = screen.getByTestId("moudir-send-btn");

    fireEvent.change(input, { target: { value: "Summarize churn by canal" } });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(screen.getByText("Summarize churn by canal")).toBeDefined();
      expect(screen.getByText(/Analysis response for: Summarize churn by canal/i)).toBeDefined();
    });
  });
});
