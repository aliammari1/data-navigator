/**
 * Phase 3 compatibility invariants for `@dn/ai-assistant`. The old
 * `@/features/data-formulator/*` / `@/platform/chat/*` forwarding shims are
 * removed, so there is a single import path (one store, one set of functions).
 *
 * Verifies the streaming / cancel / error turn lifecycle through injected host ports, zero
 * duplicate `chat.db` writes, and unchanged operations command names and
 * revision-conflict semantics.
 */

import {
  type ChatHistoryTransport,
  type ChatSessionTransport,
  configureMoudirChatHost,
  type MoudirChatHostPorts,
} from "@dn/ai-assistant";
import { useMoudirChatStore } from "@dn/ai-assistant/client";
import * as operations from "@dn/ai-assistant/operations";
import { beforeEach, describe, expect, it, vi } from "vitest";

const appendMessage = vi.fn();
const sendPrompt = vi.fn();
const notify = vi.fn();

function installFakeHost(): void {
  const chatSession: ChatSessionTransport = {
    isAvailable: () => true,
    openSession: async () => ({ model: "test.gguf", reused: false }),
    sendPrompt,
    preloadPrompt: async () => {},
    getSessionHistory: async () => [],
    generateTitle: async () => null,
    suggestFollowUps: async () => [],
    disposeSession: async () => {},
  };
  const chatHistory: ChatHistoryTransport = {
    canPersist: () => true,
    createConversation: async () => null,
    listConversations: async () => [],
    renameConversation: async () => {},
    setConversationPinned: async () => {},
    setConversationModel: async () => {},
    deleteConversation: async () => {},
    appendMessage,
    getMessages: async () => [],
    searchMessages: async () => [],
  };
  const environment: MoudirChatHostPorts["environment"] = {
    resolveDefaultDatasetId: () => "dataset",
    getActiveDatasetId: () => "dataset",
    setActiveDataset: () => {},
    notify,
    showModelRequiredDialog: () => {},
    readSetting: async () => null,
  };
  configureMoudirChatHost({
    chatSession,
    chatHistory,
    environment,
    reportContext: { loadReportContext: async () => null },
  });
}

describe("assistant migration compatibility", () => {
  describe("turn lifecycle through injected ports", () => {
    beforeEach(() => {
      vi.clearAllMocks();
      installFakeHost();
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
            messageCount: 0,
          },
        ],
      });
    });

    it("streams a turn and writes each message row exactly once", async () => {
      sendPrompt.mockImplementation(async ({ onToken }: { onToken: (chunk: string) => void }) => {
        onToken("Bonjour");
        return { text: "Bonjour", toolEvents: [] };
      });
      await useMoudirChatStore.getState().send("Salut Moudir, résume les ventes");
      const state = useMoudirChatStore.getState();
      expect({
        status: state.status,
        roles: state.messages.map((m) => [m.role, m.status]),
        writes: appendMessage.mock.calls.map(([row]) => row.role),
      }).toEqual({
        status: "idle",
        roles: [
          ["user", "done"],
          ["assistant", "done"],
        ],
        writes: ["user", "assistant"],
      });
    });

    it("settles a user cancel to idle without surfacing an error", async () => {
      sendPrompt.mockImplementation(async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      });
      await useMoudirChatStore.getState().send("Salut Moudir, résume les ventes");
      expect({
        status: useMoudirChatStore.getState().status,
        notified: notify.mock.calls.length,
      }).toEqual({ status: "idle", notified: 0 });
    });

    it("settles a failed turn into an error bubble and notifies once", async () => {
      sendPrompt.mockRejectedValue(new Error("boom"));
      await useMoudirChatStore.getState().send("Salut Moudir, résume les ventes");
      expect({
        status: useMoudirChatStore.getState().status,
        assistant: useMoudirChatStore.getState().messages.at(-1)?.status,
        notified: notify.mock.calls.map(([level, title]) => [level, title]),
      }).toEqual({
        status: "error",
        assistant: "error",
        notified: [["error", "La réponse de Moudir a échoué"]],
      });
    });
  });

  describe("operations commands", () => {
    it("keeps command names, payloads and revision-conflict detection", async () => {
      const invoker = vi.fn().mockResolvedValue({ revision: 3 });
      await operations.getChatScope("conversation-1", invoker);
      expect(invoker.mock.calls).toEqual([
        ["chat_scope_get", { conversationId: "conversation-1" }],
      ]);
      expect(
        operations.isRevisionConflictError(new Error("chat_scope_set: revision-conflict")),
      ).toBe(true);
    });
  });

  describe("chat.db rollback rehearsal", () => {
    /**
     * The pre-migration `messageFromRow` decoder (HEAD `moudir-chat-store.ts`),
     * kept verbatim as the "prior code" reader. Rollback means restoring that
     * reader against rows written by the new store: no conversion step exists.
     */
    function priorMessageFromRow(row: {
      id: number;
      role: string;
      content: string;
      parts: unknown;
      createdAt: number;
    }) {
      const persisted = (row.parts ?? null) as {
        parts?: unknown[];
        attachments?: unknown[];
        metrics?: unknown;
        datasetId?: string | null;
        model?: string;
      } | null;
      return {
        role: row.role === "assistant" ? "assistant" : "user",
        content: row.content,
        parts: Array.isArray(persisted?.parts) ? persisted.parts : [],
        attachments: Array.isArray(persisted?.attachments) ? persisted.attachments : undefined,
        datasetId: persisted?.datasetId ?? null,
      };
    }

    it("writes rows the prior reader decodes unchanged (same columns, JSON-only, no conversion)", async () => {
      vi.clearAllMocks();
      installFakeHost();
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
            messageCount: 0,
          },
        ],
      });
      sendPrompt.mockImplementation(async ({ onToken }: { onToken: (chunk: string) => void }) => {
        onToken("Bonjour");
        return { text: "Bonjour", toolEvents: [] };
      });
      const attachment = {
        type: "file" as const,
        filename: "kpi.csv",
        mediaType: "text/csv",
        url: "data:text/csv;base64,YQ==",
      };
      await useMoudirChatStore.getState().send("Salut Moudir, résume les ventes", {
        datasetId: "dataset",
        attachments: [attachment],
      });

      const rows = appendMessage.mock.calls.map(([row], index) => ({
        ...row,
        id: index + 1,
        createdAt: 1,
        // Round trip through JSON, exactly what the Tauri command stores in chat.db.
        parts: row.parts === undefined ? null : JSON.parse(JSON.stringify(row.parts)),
      }));
      const persistedKeys = rows.map((row) => Object.keys(row.parts ?? {}).sort());
      const decoded = rows.map(priorMessageFromRow);

      expect({
        columns: appendMessage.mock.calls.map(([row]) => Object.keys(row).sort()),
        persistedKeys,
        decoded,
      }).toEqual({
        columns: [
          ["content", "conversationId", "parts", "role"],
          ["content", "conversationId", "parts", "role"],
        ],
        // Only keys the prior `PersistedParts` shape knows, plus the additive `timeline` it ignores.
        persistedKeys: [
          ["attachments", "datasetId", "parts"],
          ["datasetId", "metrics", "model", "parts", "timeline"],
        ],
        decoded: [
          {
            role: "user",
            content: "Salut Moudir, résume les ventes",
            parts: [],
            attachments: [attachment],
            datasetId: "dataset",
          },
          {
            role: "assistant",
            content: "Bonjour",
            parts: [],
            attachments: undefined,
            datasetId: "dataset",
          },
        ],
      });
    });
  });
});
