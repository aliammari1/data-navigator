import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDataStore } from "@/core/stores/data-store";
import { ChatComposer } from "@/features/data-formulator/components/moudir-chat/chat-composer";
import {
  GENERAL_VOICE_PRESETS,
  MoudirVoiceQueryModal,
  TELECOM_VOICE_PRESETS,
} from "@/features/data-formulator/components/moudir-chat/moudir-voice-query-modal";
import { useMoudirChatStore } from "@/features/data-formulator/store/moudir-chat-store";
import { useAIRuntimeStore } from "@/platform/ai/provider";

vi.mock("@/platform/ai/models", () => ({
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

describe("Moudir Copilot Offline Voice-to-Text & Audio Query Simulator", () => {
  describe("MoudirVoiceQueryModal unit tests", () => {
    it("renders modal with waveform bars and telecom presets when open", () => {
      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={vi.fn()}
          onInsertQuery={vi.fn()}
          onSendQuery={vi.fn()}
          isTelecom={true}
        />,
      );

      expect(screen.getByTestId("moudir-voice-modal")).toBeInTheDocument();
      expect(screen.getByTestId("voice-waveform-bars")).toBeInTheDocument();
      expect(screen.getByTestId("voice-record-toggle")).toHaveTextContent("Démarrer la dictée");
      expect(screen.getByText("Spécialisé Télécom")).toBeInTheDocument();

      // Check presets are rendered
      expect(screen.getByTestId("voice-preset-0")).toHaveTextContent(TELECOM_VOICE_PRESETS[0]);
    });

    it("renders general presets when isTelecom is false", () => {
      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={vi.fn()}
          onInsertQuery={vi.fn()}
          onSendQuery={vi.fn()}
          isTelecom={false}
        />,
      );

      expect(screen.getByText("Général")).toBeInTheDocument();
      expect(screen.getByTestId("voice-preset-0")).toHaveTextContent(GENERAL_VOICE_PRESETS[0]);
    });

    it("toggles recording state and updates toggle button text", () => {
      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={vi.fn()}
          onInsertQuery={vi.fn()}
          onSendQuery={vi.fn()}
          isTelecom={true}
        />,
      );

      const toggleBtn = screen.getByTestId("voice-record-toggle");
      expect(toggleBtn).toHaveTextContent("Démarrer la dictée");

      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveTextContent("Arrêter l'enregistrement");

      // Stopping recording populates transcription with first preset if empty
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveTextContent("Démarrer la dictée");
      const preview = screen.getByTestId("voice-transcription-preview") as HTMLTextAreaElement;
      expect(preview.value).toBe(TELECOM_VOICE_PRESETS[0]);
    });

    it("selects preset and updates transcription preview", () => {
      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={vi.fn()}
          onInsertQuery={vi.fn()}
          onSendQuery={vi.fn()}
          isTelecom={true}
        />,
      );

      const preset2 = screen.getByTestId("voice-preset-1");
      fireEvent.click(preset2);

      const preview = screen.getByTestId("voice-transcription-preview") as HTMLTextAreaElement;
      expect(preview.value).toBe(TELECOM_VOICE_PRESETS[1]);
    });

    it("triggers onInsertQuery and closes modal on insert button click", () => {
      const handleInsert = vi.fn();
      const handleOpenChange = vi.fn();

      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={handleOpenChange}
          onInsertQuery={handleInsert}
          onSendQuery={vi.fn()}
          isTelecom={true}
        />,
      );

      // Select preset
      fireEvent.click(screen.getByTestId("voice-preset-0"));

      // Click insert
      const insertBtn = screen.getByTestId("voice-insert-btn");
      expect(insertBtn).not.toBeDisabled();
      fireEvent.click(insertBtn);

      expect(handleInsert).toHaveBeenCalledWith(TELECOM_VOICE_PRESETS[0]);
      expect(handleOpenChange).toHaveBeenCalledWith(false);
    });

    it("triggers onSendQuery and closes modal on send button click", () => {
      const handleSend = vi.fn();
      const handleOpenChange = vi.fn();

      render(
        <MoudirVoiceQueryModal
          open={true}
          onOpenChange={handleOpenChange}
          onInsertQuery={vi.fn()}
          onSendQuery={handleSend}
          isTelecom={true}
        />,
      );

      // Type manual transcription
      const preview = screen.getByTestId("voice-transcription-preview");
      fireEvent.change(preview, { target: { value: "Alerte fraude sur recharge mobile" } });

      const sendBtn = screen.getByTestId("voice-send-btn");
      expect(sendBtn).not.toBeDisabled();
      fireEvent.click(sendBtn);

      expect(handleSend).toHaveBeenCalledWith("Alerte fraude sur recharge mobile");
      expect(handleOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe("ChatComposer voice integration", () => {
    beforeEach(() => {
      useMoudirChatStore.setState({
        messages: [],
        status: "idle",
        followUps: [],
        activeId: "conv-1",
        loadingConversation: false,
      });
      useDataStore.setState({
        datasets: [
          {
            id: "ds-telecom",
            name: "DailyTransactions_1M.csv",
            rowCount: 1000000,
            columns: [
              { name: "TRANSACTION_STATUS", type: "VARCHAR" },
              { name: "CHANNEL", type: "VARCHAR" },
            ],
          },
        ],
        activeDatasetId: "ds-telecom",
      });
      useAIRuntimeStore.setState({
        model: "qwen-2.5-coder-7b.gguf",
      });
    });

    it("renders voice input button in ChatComposer toolbar and opens modal on click", () => {
      render(
        <TooltipProvider>
          <ChatComposer />
        </TooltipProvider>,
      );

      const voiceBtn = screen.getByTestId("moudir-voice-input-btn");
      expect(voiceBtn).toBeInTheDocument();

      fireEvent.click(voiceBtn);
      expect(screen.getByTestId("moudir-voice-modal")).toBeInTheDocument();
      expect(screen.getByText("Spécialisé Télécom")).toBeInTheDocument();
    });

    it("inserts voice preset into chat composer textarea", () => {
      render(
        <TooltipProvider>
          <ChatComposer />
        </TooltipProvider>,
      );

      fireEvent.click(screen.getByTestId("moudir-voice-input-btn"));
      fireEvent.click(screen.getByTestId("voice-preset-0"));
      fireEvent.click(screen.getByTestId("voice-insert-btn"));

      const textarea = screen.getByLabelText("Message pour Moudir") as HTMLTextAreaElement;
      expect(textarea.value).toBe(TELECOM_VOICE_PRESETS[0]);
    });
  });
});
