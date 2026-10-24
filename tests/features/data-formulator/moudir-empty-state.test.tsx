import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDataStore } from "@/core/stores/data-store";
import { MoudirMessageList } from "@/features/data-formulator/components/moudir-chat/message-list";
import { useMoudirChatStore } from "@/features/data-formulator/store/moudir-chat-store";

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

    expect(screen.getByText("Que souhaitez-vous explorer ?")).toBeInTheDocument();
    expect(screen.getByText("SQL et requêtes DuckDB")).toBeInTheDocument();
    expect(screen.getByText("Graphiques interactifs")).toBeInTheDocument();
    expect(screen.queryByText(/Jeu actif/i)).toBeNull();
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

    expect(screen.getByText(/Jeu actif : DailyTransactions_20260430.csv/i)).toBeInTheDocument();
    expect(screen.getByText("Télécom")).toBeInTheDocument();

    expect(screen.getByText("Audit Statuts & Taux de Succès")).toBeInTheDocument();
    expect(screen.getByText("Performance des Canaux Télécom")).toBeInTheDocument();
    expect(screen.getByText("Profil Horaire & Heure de Pointe")).toBeInTheDocument();
    expect(screen.getByText("Codes d'Erreurs & Anomalies")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /Synthèse des transactions du jour/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Top 5 des erreurs et anomalies/i }),
    ).toBeInTheDocument();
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

    const card = screen.getByRole("button", { name: /Audit Statuts & Taux de Succès/i });
    fireEvent.click(card);

    expect(sendSpy).toHaveBeenCalledWith(
      "Analyse la distribution des statuts de transaction et calcule le taux de succès global.",
    );
  });
});
