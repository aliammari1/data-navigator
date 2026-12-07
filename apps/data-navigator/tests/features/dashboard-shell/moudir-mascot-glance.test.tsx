// @vitest-environment jsdom

import type { ChatMessage } from "@dn/ai-assistant/client";
import { MoudirGlanceCard } from "@dn/ai-assistant/components";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

function createAssistantMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "msg-1",
    role: "assistant",
    content: "",
    parts: [],
    status: "done",
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe("MoudirGlanceCard", () => {
  afterEach(() => {
    cleanup();
  });

  test("renders scopeLabel pill when provided", () => {
    render(
      <MoudirGlanceCard
        status="streaming"
        messages={[]}
        pendingQuestions={0}
        side="right"
        scopeLabel="Dataset Synthétique · T1 2026"
        onOpenChat={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    const pill = screen.getByText("Dataset Synthétique · T1 2026");
    expect(pill).toBeTruthy();
    expect(pill.className).toContain("rounded-full");
  });

  test("renders up to 4 1-click clarification options and calls onAnswerClarification on click", () => {
    const onAnswerClarification = vi.fn();
    const question = "Quelle granularité souhaitez-vous analyser ?";
    const messages: ChatMessage[] = [
      createAssistantMessage({
        id: "msg-old",
        parts: [
          {
            kind: "clarification",
            question: "Ancienne question résolue ?",
            options: ["Oui", "Non"],
            answer: "Oui",
          },
        ],
      }),
      createAssistantMessage({
        id: "msg-clarify",
        parts: [
          {
            kind: "clarification",
            question,
            options: ["Mensuelle", "Trimestrielle", "Annuelle", "Par région", "Par canal"],
          },
        ],
      }),
    ];

    render(
      <MoudirGlanceCard
        status="idle"
        messages={messages}
        pendingQuestions={1}
        side="left"
        onOpenChat={vi.fn()}
        onStop={vi.fn()}
        onAnswerClarification={onAnswerClarification}
      />,
    );

    expect(screen.getByText(question)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mensuelle" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trimestrielle" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Annuelle" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Par région" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Par canal" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Trimestrielle" }));
    expect(onAnswerClarification).toHaveBeenCalledTimes(1);
    expect(onAnswerClarification).toHaveBeenCalledWith("msg-clarify", question, "Trimestrielle");
  });

  test("renders Arrêter button while streaming and calls onStop", () => {
    const onStop = vi.fn();

    render(
      <MoudirGlanceCard
        status="streaming"
        messages={[createAssistantMessage({ content: "Analyse en cours", status: "streaming" })]}
        pendingQuestions={0}
        side="right"
        onOpenChat={vi.fn()}
        onStop={onStop}
      />,
    );

    const stopButton = screen.getByRole("button", { name: "Arrêter" });
    expect(stopButton).toBeTruthy();

    fireEvent.click(stopButton);
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
