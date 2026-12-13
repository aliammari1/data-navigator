import { useMoudirChatStore } from "@dn/ai-assistant/client";
import { MoudirMessageList } from "@dn/ai-assistant/components";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { useDataStore } from "@/core/stores/data-store";

installMoudirChatHost();

describe("Moudir Context-Aware Empty State", () => {
  beforeEach(() => {
    useMoudirChatStore.setState({
      messages: [],
      loadingConversation: false,
      activeId: "test-conv",
    });
    useDataStore.setState({
      datasets: [],
      activeDatasetId: null,
    });
  });

  it("renders generic capability cards when no dataset is loaded", () => {
    render(<MoudirMessageList />);

    expect(screen.getByRole("heading", { name: /Que voulez-vous comprendre/ })).toBeInTheDocument();
    expect(screen.getByText("Que contiennent ces données ?")).toBeInTheDocument();
    expect(screen.queryByText("Comment s'est passée la journée ?")).toBeNull();
  });

  it("renders telecom-specialized capability cards and questions when a telecom dataset is active", () => {
    useDataStore.setState({
      datasets: [
        {
          id: "ds-telecom",
          name: "DailyTransactions_20260430.csv",
          tableName: "daily_transactions",
          viewName: "v_daily_transactions",
          columns: [
            {
              name: "TRANSACTION_ID",
              type: "string",
              nullCount: 0,
              distinctCount: 100,
              sample: [],
            },
            {
              name: "TRANSACTION_STATUS",
              type: "string",
              nullCount: 0,
              distinctCount: 5,
              sample: [],
            },
            {
              name: "ORIGINAL_AMOUNT",
              type: "number",
              nullCount: 0,
              distinctCount: 50,
              sample: [],
            },
            { name: "CANAL", type: "string", nullCount: 0, distinctCount: 8, sample: [] },
          ],
          rowCount: 1000000,
          sizeBytes: 150000000,
          format: "csv",
          source: "upload",
          createdAt: Date.now(),
        },
      ],
      activeDatasetId: "ds-telecom",
    });

    render(<MoudirMessageList />);

    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent?.split("\u202F?")[0]),
    ).toEqual([
      "Comment s'est passée la journée",
      "Quels canaux portent l'activité",
      "Quelles sont les heures de pointe",
      "Y a-t-il quelque chose à surveiller",
    ]);
  });

  it("triggers send with question prompt when clicking a suggestion card", () => {
    const sendSpy = vi.fn();
    useMoudirChatStore.setState({ send: sendSpy });

    useDataStore.setState({
      datasets: [
        {
          id: "ds-telecom",
          name: "DailyTransactions.csv",
          tableName: "daily_transactions",
          viewName: "v_daily_transactions",
          columns: [],
          rowCount: 500,
          sizeBytes: 50000,
          format: "csv",
          source: "upload",
          createdAt: Date.now(),
        },
      ],
      activeDatasetId: "ds-telecom",
    });

    render(<MoudirMessageList />);

    const card = screen.getByRole("button", { name: /Comment s'est passée la journée/i });
    fireEvent.click(card);

    expect(sendSpy).toHaveBeenCalledWith(
      "Fais-moi un résumé simple de la journée : volume, montant réussi et taux de réussite, avec les points marquants.",
    );
  });
});
