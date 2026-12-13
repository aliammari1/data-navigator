import {
  buildJsonInstruction,
  generateStructuredByPrompt,
  toMessages,
  toSystemUser,
} from "@dn/ai-engine";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// generateStructuredByPrompt
// ─────────────────────────────────────────────────────────────────────────────

describe("generateStructuredByPrompt", () => {
  const schema = z.object({ name: z.string() });
  const expectedInstruction = buildJsonInstruction();

  it("appends json instruction to an existing system prompt and calls provider.generate", async () => {
    const generated = {
      text: '{"name":"Alice"}',
      model: "m",
      provider: "llamacpp" as const,
      finishReason: "stop" as const,
    };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = {
      model: "my-model",
      system: "You are a helpful assistant.",
      prompt: "What is your name?",
    };

    const result = await generateStructuredByPrompt(mockProvider, req, schema);

    expect(mockProvider.generate).toHaveBeenCalledOnce();
    const callArg = mockProvider.generate.mock.calls[0][0];
    expect(callArg.system).toContain("You are a helpful assistant.");
    expect(callArg.system).toContain(expectedInstruction);
    expect(callArg.system).toContain("\n\n");
    expect(result).toEqual({ name: "Alice" });
  });

  it("uses json instruction alone when no system prompt is provided", async () => {
    const generated = { text: '{"name":"Bob"}', model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = { model: "my-model", prompt: "Name?" };

    const result = await generateStructuredByPrompt(mockProvider, req, schema);

    const callArg = mockProvider.generate.mock.calls[0][0];
    expect(callArg.system).toBe(expectedInstruction);
    expect(result).toEqual({ name: "Bob" });
  });

  it("defaults temperature to 0 when temperature is undefined in req", async () => {
    const generated = { text: '{"name":"x"}', model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = { model: "my-model", prompt: "hi" };

    await generateStructuredByPrompt(mockProvider, req, schema);

    const callArg = mockProvider.generate.mock.calls[0][0];
    expect(callArg.temperature).toBe(0);
  });

  it("preserves the caller-supplied temperature when provided", async () => {
    const generated = { text: '{"name":"x"}', model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = { model: "my-model", prompt: "hi", temperature: 0.7 };

    await generateStructuredByPrompt(mockProvider, req, schema);

    const callArg = mockProvider.generate.mock.calls[0][0];
    expect(callArg.temperature).toBe(0.7);
  });

  it("parses and validates the generated text against the schema", async () => {
    const generated = { text: '{"name":"Carol"}', model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = { model: "my-model", prompt: "p" };

    const result = await generateStructuredByPrompt(mockProvider, req, schema);

    expect(result).toEqual({ name: "Carol" });
  });

  it("propagates errors thrown by provider.generate", async () => {
    const mockProvider = { generate: vi.fn().mockRejectedValue(new Error("network error")) };

    const req = { model: "my-model", prompt: "p" };

    await expect(generateStructuredByPrompt(mockProvider, req, schema)).rejects.toThrow(
      "network error",
    );
  });

  it("propagates errors thrown by parseStructured", async () => {
    const generated = { text: "garbage", model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = { model: "my-model", prompt: "p" };

    await expect(generateStructuredByPrompt(mockProvider, req, schema)).rejects.toThrow(
      "Failed to parse structured-output as schema-valid JSON.",
    );
  });

  it("spreads all original request fields into the generate call", async () => {
    const generated = { text: '{"name":"x"}', model: "m", provider: "llamacpp" as const };
    const mockProvider = { generate: vi.fn().mockResolvedValue(generated) };

    const req = {
      model: "my-model",
      prompt: "ask",
      maxTokens: 100,
      topP: 0.9,
    };

    await generateStructuredByPrompt(mockProvider, req, schema);

    const callArg = mockProvider.generate.mock.calls[0][0];
    expect(callArg.model).toBe("my-model");
    expect(callArg.prompt).toBe("ask");
    expect(callArg.maxTokens).toBe(100);
    expect(callArg.topP).toBe(0.9);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// toMessages
// ─────────────────────────────────────────────────────────────────────────────

describe("toMessages", () => {
  it("returns an empty array when req has no system, messages, or prompt", () => {
    // Arrange
    const req = { model: "m" };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result).toEqual([]);
  });

  it("adds a system message first when req.system is present", () => {
    // Arrange
    const req = { model: "m", system: "Be helpful." };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result).toEqual([{ role: "system", content: "Be helpful." }]);
  });

  it("adds a user message last when req.prompt is present", () => {
    // Arrange
    const req = { model: "m", prompt: "Hello?" };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result).toEqual([{ role: "user", content: "Hello?" }]);
  });

  it("spreads req.messages into the output array", () => {
    // Arrange
    const messages = [
      { role: "user" as const, content: "msg1" },
      { role: "assistant" as const, content: "resp1" },
    ];
    const req = { model: "m", messages };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result).toEqual(messages);
  });

  it("returns all three sections in order: system, messages, prompt", () => {
    // Arrange
    const messages = [{ role: "user" as const, content: "earlier msg" }];
    const req = {
      model: "m",
      system: "sys",
      messages,
      prompt: "final prompt",
    };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "earlier msg" },
      { role: "user", content: "final prompt" },
    ]);
  });

  it("omits the system entry when req.system is undefined", () => {
    // Arrange
    const req = { model: "m", prompt: "hi" };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result.some((m) => m.role === "system")).toBe(false);
  });

  it("omits the prompt entry when req.prompt is undefined", () => {
    // Arrange
    const req = { model: "m", system: "sys" };

    // Act
    const result = toMessages(req);

    // Assert
    expect(result.some((m) => m.role === "user")).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// toSystemUser
// ─────────────────────────────────────────────────────────────────────────────

describe("toSystemUser", () => {
  it("extracts system from req.system and user from req.prompt when both are provided", () => {
    // Arrange
    const req = { model: "m", system: "Be concise.", prompt: "What is 2+2?" };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result).toEqual({ system: "Be concise.", user: "What is 2+2?" });
  });

  it("returns empty strings for both when req has nothing", () => {
    // Arrange
    const req = { model: "m" };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result).toEqual({ system: "", user: "" });
  });

  it("falls back to a system-role message when req.system is absent", () => {
    // Arrange
    const req = {
      model: "m",
      messages: [
        { role: "system" as const, content: "System from messages" },
        { role: "user" as const, content: "User message" },
      ],
    };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.system).toBe("System from messages");
  });

  it("returns empty string for system when no system prompt and no system message", () => {
    // Arrange
    const req = {
      model: "m",
      messages: [{ role: "user" as const, content: "Just a user message" }],
    };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.system).toBe("");
  });

  it("joins non-system messages with double newlines when req.prompt is absent", () => {
    // Arrange
    const req = {
      model: "m",
      messages: [
        { role: "user" as const, content: "First" },
        { role: "assistant" as const, content: "Second" },
        { role: "user" as const, content: "Third" },
      ],
    };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.user).toBe("First\n\nSecond\n\nThird");
  });

  it("prefers req.prompt over messages for the user field", () => {
    // Arrange
    const req = {
      model: "m",
      prompt: "Prompt wins.",
      messages: [{ role: "user" as const, content: "This is ignored." }],
    };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.user).toBe("Prompt wins.");
  });

  it("returns empty string for user when messages is empty and no prompt", () => {
    // Arrange
    const req = { model: "m", messages: [] };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.user).toBe("");
  });

  it("returns empty string for user when all messages are system-role and no prompt", () => {
    // Arrange
    const req = {
      model: "m",
      messages: [{ role: "system" as const, content: "I am the system" }],
    };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.user).toBe("");
  });

  it("returns empty string for system when messages is undefined and req.system is absent", () => {
    // Arrange
    const req = { model: "m", prompt: "hello" };

    // Act
    const result = toSystemUser(req);

    // Assert
    expect(result.system).toBe("");
  });
});
