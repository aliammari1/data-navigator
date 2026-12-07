import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AIProviderError,
  AIUnavailableError,
  generateStructuredByPrompt,
  toMessages,
  toSystemUser,
} from "../src/index.js";

describe("ai-engine provider helpers and errors", () => {
  it("constructs AIProviderError and AIUnavailableError with provider metadata", () => {
    const cause = new Error("root");
    const baseErr = new AIProviderError("boom", "llamacpp", cause);
    expect(baseErr.name).toBe("AIProviderError");
    expect(baseErr.provider).toBe("llamacpp");
    expect(baseErr.cause).toBe(cause);

    const unavailable = new AIUnavailableError("llamacpp", "model missing");
    expect(unavailable).toBeInstanceOf(AIProviderError);
    expect(unavailable.name).toBe("AIUnavailableError");
    expect(unavailable.message).toBe('AI provider "llamacpp" is not available: model missing.');
  });

  it("flattens system, messages, and prompt with toMessages", () => {
    const messages = toMessages({
      model: "m",
      system: "Be concise.",
      messages: [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello" },
      ],
      prompt: "Follow up",
    });

    expect(messages).toEqual([
      { role: "system", content: "Be concise." },
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello" },
      { role: "user", content: "Follow up" },
    ]);
  });

  it("extracts system and user pair with toSystemUser", () => {
    expect(
      toSystemUser({
        model: "m",
        messages: [
          { role: "system", content: "Sys" },
          { role: "user", content: "Part 1" },
          { role: "assistant", content: "Part 2" },
        ],
      }),
    ).toEqual({
      system: "Sys",
      user: "Part 1\n\nPart 2",
    });
  });

  it("appends JSON instruction and validates output in generateStructuredByPrompt", async () => {
    const generate = vi.fn().mockResolvedValue({
      text: '```json\n{"count": 3, "label": "ok"}\n```',
      model: "m",
      provider: "llamacpp" as const,
    });

    const schema = z.object({
      count: z.number(),
      label: z.string(),
    });

    const parsed = await generateStructuredByPrompt(
      { generate },
      { model: "m", system: "You are helpful.", prompt: "Count items." },
      schema,
    );

    expect(parsed).toEqual({ count: 3, label: "ok" });
    expect(generate).toHaveBeenCalledOnce();
    const calledWith = generate.mock.calls[0]?.[0];
    expect(calledWith.temperature).toBe(0);
    expect(calledWith.system).toContain("You are helpful.");
    expect(calledWith.system).toContain("Respond with ONLY a single valid JSON value");
  });
});
