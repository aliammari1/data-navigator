import { describe, expect, it } from "vitest";
import { type AIProvider, type ChatMessage, MoudirAssistant } from "../src/index.js";

describe("MoudirAssistant Headless Service", () => {
  it("orchestrates conversations through injected AIProvider and tracks history", async () => {
    const mockProvider: AIProvider = {
      getModelInfo: () => ({
        id: "mock-llama",
        name: "Llama 3 8B Local",
        contextWindow: 8192,
        isLocal: true,
      }),
      generate: async (messages: ChatMessage[]) => {
        const lastMsg = messages[messages.length - 1];
        return `Processed analytical response for: ${lastMsg.content}`;
      },
    };

    const assistant = new MoudirAssistant({
      provider: mockProvider,
    });

    const reply = await assistant.ask("What is total subscriber churn?");
    expect(reply).toBe("Processed analytical response for: What is total subscriber churn?");

    const history = assistant.getMessages();
    expect(history.length).toBe(2);
    expect(history[0].role).toBe("user");
    expect(history[1].role).toBe("assistant");
  });
});
