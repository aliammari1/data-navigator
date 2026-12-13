import { useMoudirChatStore } from "@dn/ai-assistant/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatToolEvent } from "@/adapters/chat/chat-session-adapter";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";

installMoudirChatHost();

const sendPrompt = vi.fn();
const appendMessage = vi.fn();

vi.mock("@dn/telecom/domain/moudir-report-context", () => ({
  loadTelecomReportContextForMoudir: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/adapters/chat/chat-session-adapter", () => ({
  sendChatPrompt: (...args: Parameters<typeof sendPrompt>) => sendPrompt(...args),
  openChatSession: vi.fn().mockResolvedValue({ model: "test.gguf" }),
  disposeChatSession: vi.fn(),
  suggestChatFollowUps: vi.fn().mockResolvedValue([]),
  generateChatTitle: vi.fn().mockResolvedValue(null),
  ChatModelUnavailableError: class extends Error {},
}));
vi.mock("@/adapters/chat/chat-history-adapter", () => ({
  appendMessageRemote: (...args: Parameters<typeof appendMessage>) => appendMessage(...args),
  getMessagesRemote: vi.fn().mockResolvedValue([]),
  createConversationRemote: vi.fn(),
  listConversationsRemote: vi.fn().mockResolvedValue([]),
  setConversationPinnedRemote: vi.fn(),
  renameConversationRemote: vi.fn(),
  setConversationModelRemote: vi.fn(),
  deleteConversationRemote: vi.fn(),
}));
vi.mock("@/adapters/settings/settings-client", () => ({
  getAppSettingRemote: vi.fn(),
}));

describe("Moudir tool event reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appendMessage.mockResolvedValue({ id: 1 });
    useMoudirChatStore.setState({
      activeId: "conversation",
      messages: [],
      status: "idle",
      conversations: [
        {
          id: "conversation",
          title: "Test",
          createdAt: 1,
          updatedAt: 1,
          pinned: false,
          datasetId: "dataset",
          model: "test.gguf",
          messageCount: 1,
        },
      ],
    });
  });

  it("persists narration, reasoning and tool events in arrival order", async () => {
    const event: ChatToolEvent = {
      callId: "one",
      name: "list_datasets",
      params: {},
      resultSummary: "[]",
      durationMs: 4,
    };
    sendPrompt.mockImplementation(async ({ onToken, onReasoning, onTool }) => {
      onReasoning("Je réfléchis.");
      onToken("Je vérifie. ");
      onTool({ ...event, started: true, resultSummary: "" });
      onTool(event);
      onToken("Terminé.");
      return { text: "Terminé.", toolEvents: [event] };
    });

    await useMoudirChatStore.getState().send("Bonjour");
    const message = useMoudirChatStore.getState().messages.at(-1);
    expect(message?.timeline).toEqual([
      { kind: "reasoning", text: "Je réfléchis." },
      { kind: "text", text: "Je vérifie. " },
      { kind: "part", index: 0 },
      { kind: "text", text: "Terminé." },
    ]);
    expect(appendMessage.mock.calls.at(-1)?.[0].parts.timeline).toEqual(message?.timeline);
  });

  it("reconciles streamed and final events, recovers missed charts, and preserves failures", async () => {
    const chart: ChatToolEvent = {
      callId: "chart",
      name: "make_chart",
      params: {
        chart_type: "bar",
        x: "channel",
        y: "sales",
        title: "Sales",
        aggregate: "sum",
        limit: 5,
        sort: "desc",
      },
      resultSummary: "Ready",
      durationMs: 1,
    };
    const failed: ChatToolEvent = {
      callId: "failed",
      name: "make_chart",
      params: {},
      resultSummary: "Invalid fields",
      durationMs: 2,
      failed: true,
    };
    const schema: ChatToolEvent = {
      callId: "schema",
      name: "get_schema",
      params: {},
      resultSummary: "Schema",
      durationMs: 1,
    };
    sendPrompt.mockImplementation(
      async ({ onTool }: { onTool: (event: ChatToolEvent) => void }) => {
        onTool({ ...schema, started: true, resultSummary: "" });
        onTool(schema);
        onTool({ ...failed, started: true, resultSummary: "" });
        return { text: "Done", toolEvents: [schema, chart, failed] };
      },
    );

    await useMoudirChatStore.getState().send("Analyse les données", { datasetId: "dataset" });
    const parts = useMoudirChatStore.getState().messages.find((m) => m.role === "assistant")?.parts;
    expect(parts).toEqual([
      expect.objectContaining({ kind: "tool", name: "get_schema", resultSummary: "Schema" }),
      expect.objectContaining({ kind: "tool", name: "make_chart", failed: true }),
      expect.objectContaining({ kind: "tool", name: "make_chart", resultSummary: "Ready" }),
      expect.objectContaining({
        kind: "chart",
        title: "Sales",
        datasetId: "dataset",
        limit: 5,
        sort: "desc",
      }),
    ]);
    expect(appendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ role: "assistant", parts: expect.objectContaining({ parts }) }),
    );
  });

  it("keeps repeated identical tool calls when events have no call ID", async () => {
    const event: ChatToolEvent = {
      name: "get_schema",
      params: {},
      resultSummary: "Schema",
      durationMs: 1,
    };
    sendPrompt.mockResolvedValue({ text: "Done", toolEvents: [event, event] });

    await useMoudirChatStore.getState().send("Analyse les données");
    const parts = useMoudirChatStore.getState().messages.find((m) => m.role === "assistant")?.parts;
    expect(parts).toHaveLength(2);
  });
});
