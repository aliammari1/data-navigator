import { useMoudirChatStore } from "@dn/ai-assistant/client";
import { ChatComposer } from "@dn/ai-assistant/components";
import { GENERAL_QUERY_PRESETS, isTelecomDataset, TELECOM_QUERY_PRESETS } from "@dn/visualization";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAIRuntimeStore } from "@/adapters/ai/provider";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDataStore } from "@/core/stores/data-store";

installMoudirChatHost();

function renderComposer() {
  return render(
    <TooltipProvider>
      <ChatComposer />
    </TooltipProvider>,
  );
}

vi.mock("@/adapters/ai/models", () => ({
  useModelStatus: () => ({
    records: [
      {
        key: "qwen-2.5-coder-7b",
        label: "Qwen 2.5 Coder 7B",
        lane: "llm",
        state: "present",
        sizeLabel: "4.5 GB",
        optional: false,
        capabilities: { tools: true },
      },
    ],
    activeRecord: null,
    installedCount: 1,
  }),
}));

describe("Moudir Copilot Natural Language Telecom Query Presets", () => {
  beforeEach(() => {
    useMoudirChatStore.setState({
      messages: [],
      status: "idle",
      followUps: [],
      activeId: "conv-1",
      loadingConversation: false,
    });
    useDataStore.setState({
      datasets: [],
      activeDatasetId: null,
    });
    useAIRuntimeStore.setState({
      model: "qwen-2.5-coder-7b.gguf",
    });
  });

  describe("isTelecomDataset classifier", () => {
    it("identifies dataset by name containing telecom or dailytransaction", () => {
      expect(isTelecomDataset({ name: "DailyTransactions_1M.csv", columns: [] })).toBe(true);
      expect(isTelecomDataset({ name: "telecom_data.parquet", columns: [] })).toBe(true);
      expect(isTelecomDataset({ name: "sales_report.csv", columns: [] })).toBe(false);
    });

    it("identifies dataset by presence of telecom domain columns", () => {
      expect(
        isTelecomDataset({
          name: "data.csv",
          columns: [{ name: "CANAL" }, { name: "TRANSACTION_STATUS" }],
        }),
      ).toBe(true);

      expect(
        isTelecomDataset({
          name: "customers.csv",
          columns: [{ name: "id" }, { name: "email" }, { name: "created_at" }],
        }),
      ).toBe(false);
    });
  });

  describe("ChatComposer Query Presets Integration", () => {
    it("renders query presets trigger in PromptInputTools", () => {
      renderComposer();
      const trigger = screen.getByTestId("query-presets-menu-trigger");
      expect(trigger).toBeInTheDocument();
      expect(trigger).toHaveTextContent("Idées");
    });

    it("displays telecom query presets when telecom dataset is active", async () => {
      useDataStore.setState({
        datasets: [
          {
            id: "ds-telecom",
            name: "DailyTransactions_1M.csv",
            tableName: "daily_transactions",
            viewName: "v_daily_transactions",
            columns: [
              { name: "CANAL", type: "string", nullCount: 0, distinctCount: 5, sample: [] },
              {
                name: "ORIGINAL_AMOUNT",
                type: "number",
                nullCount: 0,
                distinctCount: 10,
                sample: [],
              },
            ],
            rowCount: 1000000,
            sizeBytes: 100000000,
            format: "csv",
            source: "upload",
            createdAt: Date.now(),
          },
        ],
        activeDatasetId: "ds-telecom",
      });

      renderComposer();
      const trigger = screen.getByTestId("query-presets-menu-trigger");
      fireEvent.click(trigger);

      expect(await screen.findByText("Analyses Télécom rapides")).toBeInTheDocument();
      expect(screen.getByText("Top 5 canaux par revenu")).toBeInTheDocument();
      expect(screen.getByText("Heures de pointe d'échecs")).toBeInTheDocument();
      expect(screen.getByText("Conversion USSD vs Web")).toBeInTheDocument();
    });

    it("populates textarea prompt when clicking a query preset item", () => {
      useDataStore.setState({
        datasets: [
          {
            id: "ds-telecom",
            name: "DailyTransactions_1M.csv",
            tableName: "daily_transactions",
            viewName: "v_daily_transactions",
            columns: [
              { name: "CANAL", type: "string", nullCount: 0, distinctCount: 5, sample: [] },
            ],
            rowCount: 1000000,
            sizeBytes: 100000000,
            format: "csv",
            source: "upload",
            createdAt: Date.now(),
          },
        ],
        activeDatasetId: "ds-telecom",
      });

      renderComposer();
      const trigger = screen.getByTestId("query-presets-menu-trigger");
      fireEvent.click(trigger);

      const topChannelsItem = screen.getByTestId("preset-item-telecom-top-channels");
      fireEvent.click(topChannelsItem);

      const textarea = screen.getByLabelText("Message pour Moudir") as HTMLTextAreaElement;
      expect(textarea.value).toBe(TELECOM_QUERY_PRESETS[0].prompt);
    });

    it("displays general presets when active dataset is not telecom", () => {
      useDataStore.setState({
        datasets: [
          {
            id: "ds-general",
            name: "employees_2026.csv",
            tableName: "employees",
            viewName: "v_employees",
            columns: [
              { name: "name", type: "string", nullCount: 0, distinctCount: 10, sample: [] },
            ],
            rowCount: 200,
            sizeBytes: 10000,
            format: "csv",
            source: "upload",
            createdAt: Date.now(),
          },
        ],
        activeDatasetId: "ds-general",
      });

      renderComposer();
      const trigger = screen.getByTestId("query-presets-menu-trigger");
      fireEvent.click(trigger);

      expect(screen.getByText("Analyses rapides")).toBeInTheDocument();
      expect(screen.getByText("Résumé des colonnes & types")).toBeInTheDocument();
      expect(screen.getByText("Valeurs manquantes & anomalies")).toBeInTheDocument();
    });

    it("renders contextual suggestion chips when messages exist and dispatches send on click", () => {
      const sendSpy = vi.fn();
      useMoudirChatStore.setState({
        send: sendSpy,
        messages: [
          {
            id: "msg-1",
            conversationId: "conv-1",
            role: "user",
            content: "Bonjour",
            createdAt: Date.now(),
          },
          {
            id: "msg-2",
            conversationId: "conv-1",
            role: "assistant",
            content: "Bonjour ! Comment puis-je vous aider ?",
            createdAt: Date.now(),
          },
        ],
      });

      useDataStore.setState({
        datasets: [
          {
            id: "ds-telecom",
            name: "DailyTransactions_1M.csv",
            tableName: "daily_transactions",
            viewName: "v_daily_transactions",
            columns: [
              { name: "CANAL", type: "string", nullCount: 0, distinctCount: 5, sample: [] },
            ],
            rowCount: 1000000,
            sizeBytes: 100000000,
            format: "csv",
            source: "upload",
            createdAt: Date.now(),
          },
        ],
        activeDatasetId: "ds-telecom",
      });

      const firstPreset = TELECOM_QUERY_PRESETS[0].prompt;
      useMoudirChatStore.setState({
        followUps: [firstPreset, TELECOM_QUERY_PRESETS[1].prompt],
      });

      renderComposer();
      const suggestionStrip = screen.getByTestId("moudir-suggestions-strip");
      expect(suggestionStrip).toBeInTheDocument();

      const firstChip = screen.getByText(firstPreset);
      expect(firstChip).toBeInTheDocument();

      fireEvent.click(firstChip);
      expect(sendSpy).toHaveBeenCalledWith(
        firstPreset,
        expect.objectContaining({
          datasetId: "ds-telecom",
        }),
      );
    });
  });
});
